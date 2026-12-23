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
- API, 웹, 운영 화면, 운영 app, worker 이미지는 인프라 저장소(dfragon-infra)의 fleet이 빌드, 배포한다. 운영자가 Semaphore `앱 배포` template이나 `fleet/deploy.yml`에서 서비스와 제품 commit을 고르면 빌드 노드가 rootless Podman으로 빌드해 tailnet 전용 registry에 올리고 서비스를 바꾼다. 에이전트는 Semaphore integration으로만 배포한다. Push나 merge로 배포를 시작하지 않으며 이 저장소는 이미지를 빌드, 발행하지 않는다.
- 로컬 개발과 테스트에는 실제 credential을 쓰지 않는다. 공개 개발 API는 운영 Neople key를 공유하며 개발 전용 DB, 계정을 쓴다.
- 포맷은 `pnpm format`(Biome 포맷과 문장 간격 도구)으로만 맞춘다. Prettier 같은 다른 formatter를 실행하면 손대지 않은 코드의 줄바꿈까지 바뀐다.
- `pnpm-lock.yaml`과 `packages/lib/src/cp949-characters.ts`처럼 도구가 만든 파일은 손으로 고치지 않고 `pnpm install`, `pnpm --filter @dfragon/lib generate:cp949` 같은 생성 명령으로 다시 만든다.

## 배포

운영, 개발 배포는 인프라 저장소(dfragon-infra)가 맡는다. 명령과 입력의 원본은 그 저장소 `fleet/README.md`의 [배포](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포) 절이다.

- **배포 단위**: 운영 서비스는 `api`, `web`(dfragon.com), `internal`(운영 화면), `ops`(운영 app), `collector`(캐릭터 목록 worker)다. 전환 후 개발 서비스는 각자의 이미지 경로 `web-dev:<SHA>`, `api-dev:<SHA>`를 쓴다. 이미지의 서비스 값은 각각 `web`, `api`다.
- **운영 대상**: 제품 main에 포함된 40자리 commit 하나를 서비스 하나에 수동으로 올리고 고른 서비스만 다시 시작한다. 개발에서 검증한 변경도 main 병합 결과를 확인한 뒤 해당 commit을 별도로 운영에 배포한다.
- **개발 대상**: 최초 설치와 전환에는 제품 main commit만 쓰며 `api-dev` 이미지는 개발 보호 기능을 갖춰야 한다. 개발 DB 격리와 SSR, 브라우저 요청 경로를 확인하고 전환을 마치면 `web-dev`(dev.dfragon.com), `api-dev`에 원격 `dev`에 포함된 commit도 허용한다. 에이전트는 검증한 PR을 원격 `dev`에 merge할 수 있다. 사용자가 개발 배포를 요청하면 에이전트는 별도 승인 없이 검토한 원격 `dev` 이력의 40자리 commit을 서비스별 Semaphore integration으로 배포한다. 개발 API는 `deploy-api-dev`, 개발 웹은 `deploy-web-dev`만 쓴다. 개발 API는 현재 실행 중인 40자리 commit을 대조하고 새 schema에서 현재 API가 계속 동작하고 재시작할 수 있는지 확인한 뒤 배포한다. Push나 merge만으로 배포하지 않는다. 서비스를 직접 선택하는 `개발 앱 배포` template은 저장소 소유자만 실행한다.
- **순서**: `api`, `api-dev`의 migration은 각 환경의 DB에 적용한다. 운영에서는 `ops`, `collector`의 commit이 API commit에 포함돼야 하므로 `api`를 먼저 올린다. `internal`은 `ops`의 응답을 같은 commit의 schema로 검사하므로 `ops` 다음에 같은 commit으로 올린다. 개발에서는 `api-dev`를 먼저 올리고 같은 commit이나 호환되는 웹을 `web-dev`에 올린다.
- **엔진 lock**: `packages/models/score-engine.lock.json`을 바꾼 commit은 `api`와 `collector`를 같은 commit으로 올린다. 점수 엔진은 API 이미지에만 넣는다.
- **API 호환성**: `api`는 배포 전에 새 migration을 되돌릴 수 있는지, 이전 이미지가 새 schema에서 뜨는지, 새 env와 Secret이 필요한지를 확인한다. 인프라 저장소의 배포는 빌드만 하고 제품 테스트를 실행하지 않는다.
- **env, Secret, 자원 상한**: 서비스가 받는 값은 인프라 저장소가 정한다. 새 필수 env나 Secret을 읽는 변경은 인프라 저장소 PR과 노드 적용이 먼저 있어야 배포할 수 있다.
- **이미지에 없는 데이터**: 웹의 스킬 탭, 서약 탭 데이터(`/skilltab/`)와 끝난 콘텐츠 데이터(`/closed/`)는 사이트 빌드에 넣지 않는다. 인프라 저장소의 업로드 playbook이 운영 노드에 올리며 dfragon.com과 dev.dfragon.com이 같은 파일을 낸다.

## PR

최근 merge된 PR처럼 요약 뒤에 항목별 문제와 변경을 적고, 실제 실행한 검증과 머지 위험을 따로 적는다. 문서와 사용자 문구는 `pnpm check:writing`([check-writing 안내](scripts/README.md#check-writing))이 검사하는 제품 이름 표기와 문체 규칙을 따른다.

## 웹 UI 카탈로그

[웹 UI 검색](apps/storybook/README.md#웹-ui-검색)에서 `pnpm --filter @dfragon/storybook ui:find "모험단 캐릭터 표"`처럼 검색한다. 검색 결과에서 공개 import와 사용 예시, 제품 사용처, 대표 story를 확인한다. 간접 후보는 화면 상태에 따라 실제로 보이지 않을 수 있다.

UI 변경을 검토할 때는 [웹 UI 변경 검토](apps/storybook/README.md#웹-ui-변경-검토)의 `ui:review`로 재사용 후보와 비교 화면을 찾고, `ui:coverage`로 새 공개 API와 대표 story의 연결을 확인한다.

- 캐릭터 정보는 모험단 캐릭터 표, 명성, 장비 점수, 버프 점수, 장비 교체 비교표, 증감으로 찾는다.
- 장비는 마법부여 부스탯, 주요 스탯, 아이템 아이콘, 등급으로 찾는다.
- 경매 가격은 카드 최저가와 골드 숫자 포맷을 구분한다.
- 상태는 빈 상태, 오류 상태, 로딩 상태로 찾는다.
