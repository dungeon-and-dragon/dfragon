# DFragon 저장소 안내

## 먼저 읽을 곳

각 앱과 패키지의 README, `package.json`에서 설치, 실행, 빌드, 검증 명령과 입력, 폴더 위치를 확인한다. README는 이 범위만 다룬다. 동작과 응답은 코드와 테스트에서 확인한다. 개인 작업 지침은 로컬에 둔다.

## 설치

- 루트 `package.json`의 `packageManager`(pnpm 12.11.2)와 `devEngines.runtime`(Node.js 26)을 쓴다. pnpm이 스크립트에 쓸 Node.js를 받는다.
- 루트에서 `pnpm install --frozen-lockfile`로 의존성을 설치한다. 로컬 개발과 테스트에는 실제 credential을 쓰지 않는다.
- 웹 빌드 전에 `git submodule update --init packages/models/ocr-finetuned`로 OCR 모델을 받는다. [점수 엔진](packages/models/README.md#점수-엔진)은 별도로 준비한다. 라이브러리가 없으면 server-core와 API에서 실제 엔진이 필요한 테스트만 건너뛴다.

## 검증

- [변경 범위별 명령](scripts/README.md#native-validation)과 [준비 조건](scripts/README.md#verify)을 확인한다. GitHub Actions에 CI 검사가 없으므로 로컬에서 `pnpm verify`(루트 `pnpm test`)를 실행한다.
- `pnpm install`로 설치한 husky `pre-push` hook은 `pnpm verify --reuse-pass`로 같은 내용의 최근 통과 결과를 재사용한다.
- 포맷은 `pnpm format`으로만 맞춘다. `pnpm-lock.yaml`과 [생성 파일](packages/lib/README.md#개발-및-검증)은 손으로 고치지 않고 해당 명령으로 갱신한다.

## 작업 경계

- 단일 변경은 작업 브랜치에서 PR을 열어 `main`에 merge한다. `main`은 PR로만 바꾼다.
- 에이전트는 PR 본문 Merge Risk가 `되돌리기: 어려움`인 경우에만 소유자 허락을 받은 뒤 merge한다.
- 현재 PR head에서 ruleset의 필수 check가 모두 통과해야 한다. 관리자 권한으로 우회하지 않는다. 리뷰 승인은 필수가 아니며 `.github/CODEOWNERS`는 리뷰 요청 대상만 정한다.
- `v*` tag 생성과 삭제, Release 게시, ruleset, Secret, Environment와 저장소 설정 변경은 소유자가 맡는다.

## 배포

[인프라 fleet 배포 안내](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포)의 명령과 입력을 따른다. 에이전트는 아래 운영, 개발 서비스 모두 별도 허락 없이 Semaphore integration으로만 배포한다. Push나 merge로 배포를 시작하지 않는다.

- 운영은 제품 `main` 이력의 40자리 commit으로 `api`, `web`, `ops`, `internal`, `collector`를 한 번에 하나씩 배포한다. 개발에서 검증한 변경도 `main` 병합 결과를 확인해 별도로 배포한다.
- `api`를 먼저 배포한다. `ops`와 `collector`의 commit은 배포한 `api` 이력에 있어야 한다. `internal`은 `ops` 다음에 같은 commit으로 배포한다.
- `packages/models/score-engine.lock.json`을 바꾸면 `api`와 `collector`를 같은 commit으로 배포한다. 점수 엔진은 API 이미지에만 넣는다.
- 검증한 PR은 원격 `dev`에 merge할 수 있다. 원격 `dev` 이력의 40자리 commit으로 `api-dev`(`deploy-api-dev`)를 먼저 배포하고, 같거나 호환되는 commit으로 `web-dev`(`deploy-web-dev`)를 배포한다. 서비스를 직접 고르는 `개발 앱 배포` template은 소유자만 쓴다.
- 개발 웹의 SSR과 브라우저 요청은 개발 API로 연결한다. `api-dev` 이미지는 개발 환경 보호 기능을 갖춰야 한다. 개발 API는 개발 전용 DB와 계정을 쓰고 운영 Neople key를 공유한다.
- `api`, `api-dev`는 현재 실행 중인 40자리 commit과 배포 대상을 대조한다. 환경별 DB에 migration을 적용하기 전에 되돌릴 수 있는지, 새 schema에서 기존 서비스가 동작하고 이전 API 이미지가 재시작할 수 있는지 확인한다. 새 필수 env와 Secret은 인프라 PR과 노드 적용이 먼저다.
- `deploy.yml`에는 별도 제품 테스트 단계가 없다. 새 이미지를 빌드할 때 API, worker, ops의 Dockerfile이 일부 테스트를 실행한다. 기존 이미지를 재사용하면 이 검사도 생략한다.
- `/skilltab/`과 `/closed/` 데이터는 이미지와 별도로 인프라 playbook으로 올리며 운영 웹과 개발 웹이 공유한다.

## PR

요약 뒤에 문제와 변경을 짝지어 적고 실제 검증과 머지 위험을 구분한다. 문서와 사용자 문구는 [`pnpm check:writing`](scripts/README.md#check-writing)으로 검사한다.

## UI 아이콘

- 웹, 운영 화면, Storybook과 디자인 시스템의 UI 아이콘은 Phosphor만 사용한다. React에서는 `@dfragon/ui`에서 가져온다.
- 필요한 아이콘이 없으면 [공용 아이콘](packages/ui/src/icons.tsx)에 `@phosphor-icons/react`의 아이콘을 연결하고 [공개 API](packages/ui/src/index.tsx)와 Storybook의 `Components/Icons`, `Foundations`에 추가한다. 기본은 `regular`, 선택 상태는 `fill`을 쓴다.
- 아이콘 SVG와 path를 직접 작성하거나 생성하지 않는다. CSS나 문자로 아이콘을 그리지 않는다. 정적 HTML에는 Phosphor 원본이나 공용 아이콘의 렌더링 결과를 쓴다.
- 차트, 게임 아이템과 스킬 이미지, 제품 로고와 파비콘은 기존 자산과 표현을 유지한다.

## 웹 UI 카탈로그

[웹 UI 검색](apps/storybook/README.md#웹-ui-검색)과 [변경 검토](apps/storybook/README.md#웹-ui-변경-검토)는 루트에서 실행한다.

```sh
pnpm --filter @dfragon/storybook ui:find "모험단 캐릭터 표"
pnpm --filter @dfragon/storybook ui:review origin/main
pnpm --filter @dfragon/storybook ui:coverage origin/main
```

한국어 라벨로 공개 import와 제품 사용처를 찾는다. 결과가 없으면 `apps/web/src`와 Storybook의 `Screens`를 대조한다. 변경 시 재사용 후보와 비교 화면, 공개 API와 대표 story의 연결을 확인한다. [시안 보드](apps/storybook/README.md#시안-보드)는 [디자인 시스템](packages/design/design-system/README.md)의 토큰과 클래스를 쓴다.
