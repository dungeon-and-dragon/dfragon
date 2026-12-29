# DFragon

현재 속해있는 파티원, 공대원의 정보를 게임 화면에서 가져와 확인할 수 있는 웹 앱입니다.

## 웹에서 쓰기

[dfragon.com](https://dfragon.com) 첫 화면에서 설치 없이 바로 씁니다. 폭 375px 이상의 휴대폰과 데스크톱 브라우저를 지원합니다.

파티와 공대는 데스크톱 브라우저에서 [멀티서치](https://dfragon.com/lab/multisearch)를 열어 확인합니다.

1. 카드의 서버와 닉네임을 입력해 직접 검색할 수 있습니다. 서버와 닉네임은 언제든 고쳐 다시 조회할 수 있습니다.
2. 던파 창을 **Alt+PrtSc**로 찍어 **Ctrl+V**로 붙여 넣으면 지금 화면(파티, 공대)의 닉네임을 읽고 검색합니다. 전체 화면 스크린샷은 던파 창이 화면 왼쪽 위에 있을 때만 파티를 찾으므로 Alt+PrtSc를 권합니다.
3. 상단 바의 게임 연결을 눌러 던파 창을 화면 공유하면 캡처 버튼으로 공유 화면에서 한 장을 읽습니다.

공대는 공대 상세 창을 연 상태로 찍거나 공유합니다.

게임 설정의 **화면 > 폰트 설정**에서 폰트를 **돋움**으로 두어야 닉네임을 인식(OCR)할 수 있습니다.

<img src="assets/readme/game-font-dotum.png" width="594" alt="게임 설정의 폰트 설정에서 돋움을 고른 화면" />

## Desktop 앱

Windows용 Desktop 앱은 더 개발하지 않습니다. 소스는 [`v1.0.2` tag](https://github.com/dungeon-and-dragon/dfragon/tree/v1.0.2)에 있고, 이전 Release의 포터블 exe는 그대로 남아 있습니다.

## 개발

pnpm workspace 모노레포입니다.

| 경로 | 내용 |
| --- | --- |
| [`apps/api`](apps/api/README.md) | Neople 오픈 API를 조회해 캐시하는 공개 캐릭터 API |
| [`apps/worker`](apps/worker/README.md) | 캐릭터 목록 수집과 배치 job을 돌리는 worker |
| [`apps/ops`](apps/ops/README.md) | 운영 화면이 부르는 job, queue, 수집 대기열, 실험실 아이템과 재화 경로를 내는 운영 app |
| [`apps/internal`](apps/internal/README.md) | 저장소 소유자가 쓰는 운영 화면(internal.dfragon.com) |
| [`apps/web`](apps/web/README.md) | 웹 앱의 화면, 브라우저 host, OCR과 검색 로직(dfragon.com) |
| [`apps/storybook`](apps/storybook/README.md) | 토큰, 공용 컴포넌트, 화면을 실제 코드로 미리 보는 Storybook |
| [`packages/database`](packages/database/README.md) | API, worker, 운영 app의 PostgreSQL 설정, Prisma migration과 migration CLI |
| [`packages/lib`](packages/lib/README.md) | API, worker, 운영 app, 웹, 운영 화면이 함께 쓰는 입력 규칙, 게임 UI 좌표, 픽셀 계산 |
| [`packages/neople`](packages/neople/README.md) | API와 worker가 쓰는 Neople 오픈 API, 이미지 서버 client와 응답 schema |
| [`packages/http-server`](packages/http-server/README.md) | API, 운영 app, worker가 함께 쓰는 Hono app 생성, access log, 실패 응답 |
| [`packages/server-core`](packages/server-core/README.md) | API의 점수 엔진, 클리어 통계와 API, worker가 함께 쓰는 캐릭터 상세, 공용 아이템, 타임라인 코드 |
| [`packages/design`](packages/design/README.md) | 디자인 토큰, 기본 CSS와 글꼴 |
| [`packages/ui`](packages/ui/README.md) | 공용 컴포넌트 |
| [`packages/licenses`](packages/licenses/README.md) | 배포물에 넣는 오픈소스 고지 수집 |
| [`packages/models`](packages/models/README.md) | OCR 모델 submodule과 점수 엔진 lock 파일 |

설치, 검증 명령과 작업 경계는 [AGENTS.md](AGENTS.md)에서 시작합니다.

---

배포한 사이트에 포함된 오픈소스 고지의 위치는 [Web 안내의 글꼴과 고지](apps/web/README.md#글꼴과-고지)에 있습니다.

<a href="https://developers.neople.co.kr"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/src/shared/assets/neople-open-api-gray.png" /><img src="apps/web/src/shared/assets/neople-open-api-color.png" width="132" height="37" alt="Neople 오픈 API" /></picture></a>
