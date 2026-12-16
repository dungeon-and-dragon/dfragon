# DFragon 저장소 안내

누가 작업하든 참인 저장소 사실만 적는다. 개인 작업 습관은 각자 로컬 지침에서 관리한다.

## 먼저 읽을 곳

- 각 app, package의 README와 `package.json`: 설치, 실행, 빌드, 검증 명령과 입력, 폴더 위치. README에는 이 범위만 적고 동작 설명, 응답 필드의 뜻, 측정 근거, 운영 절차는 늘리지 않는다. 동작은 코드와 테스트가 원본이다.
- [웹 UI 카탈로그](#웹-ui-카탈로그)에서 한국어로 검색한다. 목록에 없으면 화면의 한국어 라벨로 `apps/web/src`의 사용처와 Storybook의 `Screens`를 찾고, JSX에서 심벌을 따라 `shared/ui`, 각 슬라이스의 `index.ts`, `packages/ui/src/index.tsx`의 공개 API와 `Components`, `Patterns` 예시를 대조한다. 예를 들어 모험단은 `pages/weekly/WeeklyClearTable.tsx`에서 `#widgets/character-table`의 `CharacterCell`과 수치를 조합한다. 수치 예시는 `Patterns/표/캐릭터수치`에 있다.
- [Storybook 안내의 시안 보드](apps/storybook/README.md#시안-보드): 화면 시안을 보고, 고치고, 더하는 방법. 토큰과 컴포넌트 클래스를 쓰는 법은 [디자인 시스템 안내](packages/design/design-system/README.md)에 있다.
- [scripts 안내의 Native validation](scripts/README.md#native-validation): 로컬 실행과 변경 범위별 검증 명령

## 설치

- Node.js 26(root `package.json`의 `devEngines.runtime`이 고정한 버전을 pnpm이 내려받아 script에 쓴다. API의 `engines`는 `>=26.11.1 <27`)과 pnpm 12.11.2(root `package.json`의 `packageManager`)를 쓴다.
- 의존성은 `pnpm install --frozen-lockfile`로 설치한다.
- `pnpm verify`의 Web 빌드는 OCR 모델 submodule(`packages/models/ocr-finetuned`)이 있어야 통과한다. 점수 엔진은 `packages/models/score-engine.lock.json`이 엔진 소스 commit을 고정하고 인프라 빌드 노드가 API, worker 이미지를 빌드할 때 그 commit으로 빌드한다. 로컬에 `packages/models/score-engine/`의 라이브러리가 없으면 `@dfragon/server-core` 테스트 가운데 실제 엔진 계산과 점수 worker를 띄운 종료 확인, API 테스트 가운데 실제 엔진을 연 상세 응답 확인만 건너뛴다. OCR 모델을 받으려면 `git submodule update --init --recursive`를 실행한다.

## 검증

- GitHub Actions에는 CI 검사 workflow가 없다. 검사는 로컬에서 실행한다.
- `pnpm verify`가 저장소 검사를 차례로 실행한다. Root `pnpm test`도 `pnpm verify`를 실행한다.
- `pnpm install`이 husky `pre-push` hook을 설치하며, hook이 push 전에 `pnpm verify --reuse-pass`를 실행한다. 같은 내용을 직접 `pnpm verify`로 통과한 직후면 다시 검사하지 않는다.
- 변경 범위별 명령 조합은 [Native validation](scripts/README.md#native-validation), 준비 조건은 [`verify` 안내](scripts/README.md#verify)를 따른다.

## 작업 경계

- main은 ruleset에 따라 PR로만 바꾸며, 작업 브랜치에서 PR을 연다.
- PR merge는 저장소 소유자가 하거나 에이전트가 대신 한다. 에이전트는 되돌리기 어려운 PR(PR 본문 Merge Risk의 `되돌리기: 어려움`)만 소유자 허락을 받은 뒤 merge하고, 나머지 PR은 허락을 묻지 않고 merge한다.
- 에이전트는 ruleset이 요구하는 check가 있으면 현재 PR head에서 통과했을 때만 merge한다. 관리자 권한으로 ruleset을 건너뛰는 merge(`gh pr merge --admin`)는 하지 않는다.
- PR merge에는 리뷰 승인을 요구하지 않는다. `.github/CODEOWNERS`는 리뷰 요청 대상만 정한다. 저장소 관리자는 PR merge 때 ruleset 조건을 건너뛸 수 있다.
- `v*` tag 생성과 삭제, Release 게시는 저장소 소유자가 한다. Desktop 앱은 중단했고 소스는 `v1.0.2` tag에 있다(ADR 0008).
- Ruleset, Secret, Environment와 저장소 설정도 저장소 소유자가 바꾼다.
- API, 웹, 운영 화면, 운영 app, worker 이미지는 인프라 저장소(dfragon-infra)의 fleet이 빌드, 배포한다. 운영자가 Semaphore `앱 배포` template이나 `fleet/deploy.yml`로 제품 main commit을 고르면 빌드 노드가 rootless Podman으로 빌드해 tailnet 전용 registry에 올리고 서비스를 바꾼다. 에이전트는 Semaphore integration으로만 배포한다. main merge는 배포로 이어지지 않으며, 이 저장소는 이미지를 빌드, 발행하지 않는다.
- 개발과 테스트에는 실제 credential을 쓰지 않는다.
- 포맷은 `pnpm format`(Biome 포맷과 문장 간격 도구)으로만 맞춘다. Prettier 같은 다른 formatter를 실행하면 손대지 않은 코드의 줄바꿈까지 바뀐다.
- `pnpm-lock.yaml`과 `packages/lib/src/cp949-characters.ts`처럼 도구가 만든 파일은 손으로 고치지 않고 `pnpm install`, `pnpm --filter @dfragon/lib generate:cp949` 같은 생성 명령으로 다시 만든다.

## 배포

운영 배포는 인프라 저장소(dfragon-infra)가 맡는다. 명령과 입력의 원본은 그 저장소 `fleet/README.md`의 [배포](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포) 절이다.

- **배포 단위**: 서비스는 `api`, `web`(dfragon.com), `web-dev`(dev.dfragon.com), `internal`(운영 화면), `ops`(운영 app), `collector`(캐릭터 목록 worker)다. `web-dev`는 `web` 이미지를, `collector`는 `apps/worker` 이미지를 쓴다.
- **대상**: 제품 main에 포함된 40자리 commit 하나를 서비스 하나에 올리고, 고른 서비스만 다시 시작한다. `apps/worker`나 `packages/server-core`를 바꾼 commit으로 `api`만 올리면 `collector`는 이전 commit으로 남는다.
- **순서**: migration은 API가 시작할 때만 적용한다. `ops`, `collector`의 commit은 API commit에 포함돼야 하므로 `api`를 먼저 올린다. `internal`은 `ops`의 응답을 같은 commit의 schema로 검사하므로 `ops` 다음에 같은 commit으로 올린다.
- **엔진 lock**: `packages/models/score-engine.lock.json`을 바꾼 commit은 `api`와 `collector`를 같은 commit으로 올린다. 두 이미지가 같은 엔진을 넣는다.
- **API 호환성**: `api`는 배포 전에 새 migration을 되돌릴 수 있는지, 이전 이미지가 새 schema에서 뜨는지, 새 env와 Secret이 필요한지를 확인한다. 인프라 저장소의 배포는 빌드만 하고 제품 테스트를 실행하지 않는다.
- **env, Secret, 자원 상한**: 서비스가 받는 값은 인프라 저장소가 정한다. 새 필수 env나 Secret을 읽는 변경은 인프라 저장소 PR과 노드 적용이 먼저 있어야 배포할 수 있다.
- **이미지에 없는 데이터**: 웹의 스킬 탭, 서약 탭 데이터(`/skilltab/`)와 끝난 콘텐츠 데이터(`/closed/`)는 사이트 빌드에 넣지 않는다. 인프라 저장소의 업로드 playbook이 운영 노드에 올리며 dfragon.com과 dev.dfragon.com이 같은 파일을 낸다.

## PR

최근 merge된 PR처럼 요약 뒤에 항목별 문제와 변경을 적고, 실제 실행한 검증과 머지 위험을 따로 적는다. 문서와 사용자 문구는 `pnpm check:writing`([check-writing 안내](scripts/README.md#check-writing))이 검사하는 제품 이름 표기와 문체 규칙을 따른다.

## 웹 UI 카탈로그

[Storybook을 실행](apps/storybook/README.md#실행과-검증)한 뒤 검색어 링크로 예시를 연다. 공개 경로에서 예시의 심벌을 named import한다. 예를 들어 모험단 캐릭터 표에는 `import { CharacterCell } from '#widgets/character-table'`을 쓴다.

| 검색어와 story | 공개 경로 | 사용 예시 | 제품 사용처와 선택 기준 |
| --- | --- | --- | --- |
| [모험단 캐릭터 표](http://localhost:6006/?path=/story/screens-모험단--모험단) | `#widgets/character-table` | `<CharacterCell character={row} />` | [WeeklyClearTable](apps/web/src/pages/weekly/WeeklyClearTable.tsx)에서 서버, 이름, 직업을 조합한다. 레이드 열은 표에서 정한다. |
| [명성, 장비 점수, 버프 점수](http://localhost:6006/?path=/story/patterns-표--캐릭터수치) | `#widgets/character-table` | `<CharacterMetric kind="fame" value={fame} />` | [ScoreValue](apps/web/src/widgets/character-table/ui/ScoreValue.tsx)에서 장비는 `equipment`, 버프는 `buff`로 구분한다. 근사값 정보가 있는 목록은 `<ScoreValue score={row.score} />`를 쓴다. |
| [장비 교체 비교표, 증감](http://localhost:6006/?path=/story/screens-실험실-경매-보주--비교) | `#widgets/character-table` | `<CharacterComparisonTable role={comparison.orb.role} rows={rows} />` | [OrbTable](apps/web/src/pages/lab-auction-orbs/OrbTable.tsx)처럼 현재 마법부여와 명성, 점수의 변화량을 함께 비교한다. 보주 역할에 따라 딜러는 장비 점수, 버퍼는 버프 점수를 표시한다. |
| [마법부여 부스탯, 주요 스탯](http://localhost:6006/?path=/story/components-enchantlines--버퍼) | `#entities/character` | `<EnchantLines options={item.enchants} />` | [EquipmentTable](apps/web/src/pages/character/tabs/equipment/EquipmentTable.tsx)은 좁은 화면에서 부 스탯을 숨기려고 `hideMinorOnMobile`을 더한다. |
| [경매 가격, 카드 최저가](http://localhost:6006/?path=/story/components-auctioncardprice--카드최저가) | `#entities/item` | `<AuctionCardPrice unitPrice={orb.unitPrice} />` | [AuctionOrbChoice](apps/web/src/widgets/auction-orb-choice/AuctionOrbChoice.tsx)처럼 라벨과 골드 단위를 함께 표시한다. [가격 없음](http://localhost:6006/?path=/story/components-auctioncardprice--가격없음)은 `null`로 전달한다. |
| [골드 숫자 포맷](http://localhost:6006/?path=/story/components-auctioncardprice--카드최저가) | `#shared/lib/gold-text` | `goldText(19300000)` | [LabItemTable](apps/web/src/pages/lab/LabItemTable.tsx)처럼 숫자만 필요할 때 쓴다. 카드 가격 예시에서 단위를 뺀 `1,930만`에 해당한다. |
| [아이템 아이콘, 등급](http://localhost:6006/?path=/story/screens-캐릭터-상세--장비) | `#entities/character` | `<ItemIcon itemId={item.itemId} rarity={item.rarity} />` | [장비 행](apps/web/src/pages/character/tabs/equipment/item-parts.tsx)에서 등급 테두리를 표시한다. ID가 없으면 URL이 있어도 빈 칸이다. |
| [빈 상태](http://localhost:6006/?path=/story/patterns-상태--빈상태), [오류 상태](http://localhost:6006/?path=/story/patterns-상태--오류) | `#shared/ui/ListBox` | `<ListBox name={name}>{message}</ListBox>` | [CharacterListBox](apps/web/src/pages/guild/components/CharacterListBox.tsx)처럼 목록을 감싼다. 오류 문구에만 `role="alert"`를 둔다. |
| [로딩 상태](http://localhost:6006/?path=/story/patterns-상태--받는중) | `#shared/ui/LoadingLine` | `<LoadingLine />` | [SkillTab](apps/web/src/pages/character/tabs/SkillTab.tsx)처럼 진행 표시와 상태 문구를 함께 둔다. |
