# DFragon API

`apps/api`는 공개 캐릭터 API와 선택 입력으로 켜는 Discord 계정 API를 제공합니다.
Neople 응답 캐시는 API 메모리에 있어 노드마다 따로 둡니다.
DB 설정이 있으면 상세 조회한 캐릭터의 기본 정보를 PostgreSQL에 저장하고 타임라인 동기화 요청을 넣으며, 모험단, 길드, 랭킹, 통계 경로가 저장한 값을 읽습니다.
캐릭터 수집 worker는 [`apps/worker`](../worker/README.md)에 있습니다.

## 코드 위치

`src/`는 계층 폴더로 나눕니다(ADR 0047, ADR 0057).
`src/` 바로 아래에는 진입 파일 `main.ts`와 다섯 계층 폴더만 둡니다.
진입 파일은 설정과 runtime을 연결하며, build 뒤 `dist/main.js`로 실행합니다.
계층 폴더 사이의 import 방향과 계층 밖 파일은 `pnpm lint`가 `src/` 전체에서 검사합니다.
앱을 만드는 `src/runtime/api-app.ts`가 route를 모으는 파일(`src/runtime/routes/`), 공개 app의 조립 함수(`src/runtime/api-services.ts`)가 아닌 기능 파일을 import하는 것도 `pnpm lint`가 막습니다.
운영 경로는 [운영 app](../ops/README.md)에 있습니다.

| 폴더 | 담는 것 |
| --- | --- |
| `src/main.ts` | API의 진입 파일 |
| `src/domain/<기능>/` | 순수 계산, 표, 타입, 실패 종류 |
| `src/application/<기능>/` | Service, Service가 받는 Repository interface와 DB가 아닌 의존성의 함수 타입(port) |
| `src/infrastructure/neople/`, `src/infrastructure/database/` | Repository와 port를 Neople 호출, DB 읽기와 쓰기로 구현한 adapter |
| `src/presentation/http/` | Controller, 요청과 응답 DTO, 실패를 HTTP 응답으로 바꾸는 표 |
| `src/runtime/` | 설정 읽기, 외부 client 생성, 앱 조립 |
| `src/runtime/api-services.ts` | 공개 app의 service, 타임라인 동기화 요청, 점수 엔진 조립과 종료 순서 |
| `src/runtime/routes/` | 기능의 Controller에 Service를 넘겨 공개 app에 붙이는 함수(`api.ts`) |

기능을 하나 더하면 아래 파일을 만듭니다.
기능 폴더(`domain/<기능>/`, `application/<기능>/`, `presentation/http/<기능>/`) 안의 파일은 역할 이름으로, 여러 기능을 담는 폴더(`infrastructure/neople/`, `infrastructure/database/` 등) 안의 파일은 기능 이름으로 짓습니다.

| 파일 | 내용 |
| --- | --- |
| `src/domain/<기능>/<내용>.ts` | 계산, 표, 타입. 이름은 담은 내용으로 짓습니다(예: `grade.ts`, `items.ts`) |
| `src/domain/<기능>/failure.ts` | 실패 class와 실패 종류 |
| `src/application/<기능>/service.ts` | 판단, 조합과 실패 종류를 던지는 `<기능>Service` class. constructor는 Repository, port 순서로 받습니다 |
| `src/application/<기능>/repository.ts` | Service가 받는 DB 읽기와 쓰기 `<기능>Repository` interface |
| `src/application/<기능>/ports.ts` | Neople 호출, queue처럼 DB가 아닌 의존성의 함수 타입 |
| `src/infrastructure/database/<기능>.ts` | `@dfragon/database` 함수를 부르는 `Database<기능>Repository` class |
| `src/infrastructure/neople/<기능>.ts` | port의 Neople 구현 |
| `src/presentation/http/<기능>/dto.ts` | 요청 zod schema와 `z.infer` type, 응답 type과 `to<X>Response` 함수 |
| `src/presentation/http/<기능>/controller.ts` | Service를 받아 `routes()`로 기능의 route 묶음을 만드는 `<기능>Controller` class |
| `src/presentation/http/<기능>/failures.ts` | 실패 종류를 status, `error.code`, `error.message`로 바꾸는 표 |
| `src/runtime/api-services.ts` | 공개 app 기능의 Service를 만들어 `services`에 더합니다. 닫을 것이 있으면 종료 순서에 더합니다 |
| `src/runtime/routes/api.ts` | 기능의 Controller를 만들어 공개 app의 경로에 붙입니다 |

Repository와 port를 쓰지 않는 경로(`health`, `version`)는 Controller만 둡니다.

기능 폴더(`domain/<기능>/`, `application/<기능>/`, `infrastructure/<기술>/`, `presentation/http/<기능>/`)에는 `index.ts`를 둡니다(ADR 0070).
`index.ts`는 폴더 밖에서 쓰는 이름만 `export { 이름 } from './파일.js'`로 다시 내보냅니다.
폴더 밖에서는 `'#application/<기능>/index.js'`처럼 `index.js`만 import하고, 같은 폴더 안의 파일끼리는 직접 import합니다.
`application/<기능>/repository.ts`, `ports.ts`는 `index.ts`가 다시 내보내지 않고, infrastructure와 runtime이 파일을 직접 import합니다.
계층 폴더 바로 아래의 파일과 `src/runtime/`은 파일을 직접 import합니다.
자기 폴더 밖의 파일은 `#domain/*`, `#application/*`, `#infrastructure/*`, `#presentation/*`, `#runtime/*` alias로 가져오고 `.js` 확장자를 적습니다.
같은 폴더의 파일만 `./파일.js`로 가져옵니다.

여러 기능이 함께 쓰는 코드는 `src/presentation/http/disconnected-request.ts`처럼 그 계층 폴더 바로 아래에 둡니다.
여러 기능이 함께 쓰는 실패는 `packages/server-core/src/domain/character-failure.ts`처럼 종류만 두고, 응답 표는 `src/presentation/http/character-failures.ts`처럼 둡니다.
API, 운영 app, worker가 함께 쓰는 access log, 404와 실패 응답, 공통 header, 공통 middleware 등록과 server 시작, 종료는 [`@dfragon/http-server`](../../packages/http-server/README.md)에 있습니다.
API의 점수 엔진, 클리어 통계와 API, 캐릭터 수집 worker가 함께 쓰는 캐릭터 상세, 공용 아이템, 타임라인 코드는 [`@dfragon/server-core`](../../packages/server-core/README.md)에 있습니다.
오류 chain 정제는 `@dfragon/lib/error-chain`, 빌드 정보 읽기는 `src/infrastructure/build-info.ts`, 버전 route는 `src/presentation/http/version/controller.ts`에 있습니다.

## 준비할 입력

`.env.example`을 앱의 `.env`로 복사해 채웁니다. 실제 secret은 Git 밖에서 관리하고, 로컬 개발과 테스트에는 실제 credential을 쓰지 않습니다.
공개 개발 API는 운영 Neople key를 공유하며 개발 전용 DB, 계정을 씁니다.

| 입력 | 필수 | 내용 |
| --- | --- | --- |
| `PORT` | 필수 | ASCII 십진 정수 1~65535 |
| `DFRAGON_DEPLOYMENT` | 개발 배포 | `dev`를 지정합니다. 운영 배포와 로컬 실행에서는 생략합니다 |
| `NEOPLE_API_KEY` 또는 `NEOPLE_API_KEY_FILE` | 필수 | Neople key 직접 입력 또는 key 파일의 절대 경로 |
| `NEOPLE_BUDGET_DB_HOST`, `NEOPLE_BUDGET_DB_PORT` | 필수 | 제품 DB와 분리한 Neople 조정 DB 주소와 포트 |
| `NEOPLE_BUDGET_DB_PASSWORD_FILE` 또는 `NEOPLE_BUDGET_DB_PASSWORD` | 필수 | 서비스별 전용 계정의 비밀번호 파일 절대 경로 또는 직접 입력 |
| `NEOPLE_BUDGET_SIGNAL_DIR` | 필수 | 중단 신호를 저장할 서비스별 쓰기 가능한 영구 디렉터리의 절대 경로 |
| `LOCAL_HTTPS_CERT_FILE`, `LOCAL_HTTPS_KEY_FILE`, `API_ORIGIN` | 로컬 개발 | [로컬 개발 명령](#로컬-개발-명령) 참고 |
| `SCORE_LIBRARY_FILE` | 선택 | 점수 엔진 라이브러리(macOS `libdnfscore.dylib`, Linux `libdnfscore.so`)의 절대 경로. 없으면 점수 없이 실행합니다 |
| `SKILL_RATES_MODULE_DIR` | 선택 | 스킬 계산 모듈(`index.js`, `build-info.json`)이 있는 디렉터리의 절대 경로. 없으면 스킬 퍼쿨 표 없이 실행합니다 |
| `PACKAGE_MARKET_URL` | 선택 | 블로그 패키지 시세 목록 JSON 주소. 기본값은 `https://dfragon.com/data/package-market.v1.json`입니다 |
| `PROFESSIONS_CATALOG_URL` | 선택 | 전문직업 카탈로그 JSON 주소. 기본값은 `https://dfragon.com/professions/professions.v1.json`입니다 |
| `DISCORD_WEB_ORIGIN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` 또는 `DISCORD_CLIENT_SECRET_FILE` | 선택 | [Discord 로그인 설정](#discord-로그인-설정) 참고 |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` 또는 `DB_PASSWORD_FILE` | 개발 배포 필수, 그 외 선택 | [DB와 migration](#db와-migration) 참고 |

Secret은 직접 입력과 `_FILE` 가운데 하나만 지정합니다. 둘 다 지정하거나 빈 값, 상대 경로, 읽을 수 없는 파일이면 값과 경로 없이 시작 전에 실패합니다.
파일은 UTF-8로 읽고 끝의 줄바꿈을 뺍니다. DB 비밀번호는 끝의 공백까지 뺍니다. 값을 바꾸면 앱을 다시 시작합니다.
로컬 점수 엔진과 스킬 계산 모듈은 [`@dfragon/models` 안내](../../packages/models/README.md)대로 직접 빌드한 파일을 지정합니다.

## DB와 migration

개발 배포에는 `DB_NAME=dfragon_dev`, `DB_USERNAME=dfragon_dev_api`와 나머지 DB 입력을 모두 지정합니다.
운영 배포와 로컬 실행에서는 DB 입력 다섯 개를 모두 지정하면 PostgreSQL을 쓰고, 모두 생략하면 DB 없이 뜹니다. 일부만 지정하면 시작 전에 실패합니다.
DB 설정이 있으면 listen 전에 [`@dfragon/database`](../../packages/database/README.md)가 적용하지 않은 migration을 적용합니다(ADR 0014). Migration은 `public` schema 안에서만 합니다.
연결, 인증, migration이 실패하면 `API failed to start`와 nonzero exit로 끝나고 `/health`를 열지 않습니다.
시작 경로는 Prisma 출력을 버리므로, 원인은 같은 DB 설정으로 `@dfragon/database`의 `db:migrate:status`, `db:migrate:deploy`를 실행해 봅니다.
Migration 파일, 설정 읽기와 CLI는 `packages/database`에 있습니다.

## Discord 로그인 설정

Discord 로그인을 켤 때는 세 설정과 DB 입력을 모두 지정합니다.
Discord 입력을 모두 생략하면 공개 API를 그대로 실행합니다.

1. [Discord Developer Portal의 Applications](https://discord.com/developers/applications)에서 환경에 맞는 앱의 OAuth2 화면을 엽니다.
   Redirects에 운영은 `https://dfragon.com/api/auth/discord/callback`, 개발은 `https://dev.dfragon.com/api/auth/discord/callback`을 등록합니다.
2. `DISCORD_WEB_ORIGIN`에 콜백을 등록한 웹의 HTTPS origin을 넣고 `DISCORD_CLIENT_ID`와 secret 입력을 지정합니다.
   웹에서 같은 origin의 `/api/`를 API로 프록시하고 `/api` prefix를 뗍니다.
   가입 동의 취소와 탈퇴 요청은 각각 `POST /api/auth/consent/cancel`, `POST /api/auth/account/delete`로 받습니다.
   프록시에서 계정 응답을 캐시하지 않고 요청 query, cookie와 응답의 `Location`, `Set-Cookie`를 로그에 남기지 않도록 설정합니다.
3. 웹에서 로그인 진입을 열기 전에 API를 시작합니다.
   API가 listen 전에 DB migration을 적용합니다.
   Migration은 새 테이블만 추가하므로 API 이미지를 이전 버전으로 바꿀 때 기존 데이터와 새 테이블을 남길 수 있습니다.

## 로컬 개발 명령

API는 `https://localhost:3443`을 사용합니다.

```sh
pnpm --filter @dfragon/api dev
```

`LOCAL_HTTPS_CERT_FILE`, `LOCAL_HTTPS_KEY_FILE`을 신뢰한 localhost 인증서의 절대 경로로, `API_ORIGIN`을 `https://localhost:3443`으로 지정합니다.
TLS 파일의 key 일치와 localhost, port 입력은 listen 전에 확인하며 client의 신뢰 체인 검증을 끄지 않습니다.
별도 Node client는 실행 전 `NODE_EXTRA_CA_CERTS`에 개발 CA의 공개 certificate를 지정하고, 브라우저는 OS 인증서 신뢰를 씁니다.
`build` 뒤 `start`로 compiled ESM entry를 실행할 수도 있습니다.

## 테스트

```sh
pnpm --filter @dfragon/api test
```

HTTP, 설정과 build를 검증합니다. `packages/models/score-engine/`에 엔진 라이브러리가 없으면 실제 엔진을 연 상세 응답 확인만 건너뜁니다.
Discord 계정 통합 테스트를 실행하려면 로컬 PostgreSQL에 DB `discord_accounts_test`, 계정 `account_test`, 합성 비밀번호 `synthetic`을 준비합니다.
해당 DB에 migration을 적용한 뒤 `DFRAGON_TEST_ACCOUNTS_PORT`에 접속 포트를 넣어 `test`를 실행합니다.
테스트는 Discord 응답 대역을 사용합니다.

변경 범위별 명령 조합은 [Native validation](../../scripts/README.md#native-validation)을 따릅니다. 로컬 성공은 실제 DNS, TLS 검증을 대신하지 않습니다.

## 서버 이미지

API 이미지는 운영자가 고른 main commit을 인프라의 빌드 노드가 빌드해 배포합니다. 제품 main merge는 이미지를 빌드하거나 배포하지 않습니다.
빌드, 배포 절차와 이미지 이름, 비밀값 전달, 서버 권한은 [인프라 fleet 안내](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포)를 따릅니다.

로컬 빌드는 [엔진 라이브러리를 직접 빌드해](../../packages/models/README.md) `packages/models/score-engine/libdnfscore.so`에 둔 뒤 실행합니다. 엔진 파일이 없으면 빌드에 실패합니다.
Apple Silicon Mac에서는 `~/.config/containers/containers.conf`의 `[machine]`에 `provider = "applehv"`, `rosetta = true`를 두고 `podman machine`을 만듭니다. qemu 에뮬레이션에서는 빌드 안의 API 테스트가 5초 timeout을 넘겨 실패합니다.

```sh
podman build --platform linux/amd64 --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" -f apps/api/Dockerfile -t dfragon-api:local .
```

`SOURCE_COMMIT`을 생략한 이미지는 commit 정보 없이(`commit: null`) 만들어집니다. 비밀값은 빌드 인자나 Dockerfile `ENV`로 넣지 않습니다.

이미지는 UID/GID `1000:1000`으로 실행하며 다음 입력을 받습니다.

- `PORT`(운영은 3000)는 반드시 지정합니다. `EXPOSE 3000`은 기본값이 아닙니다.
- Neople key는 직접 입력이나 `_FILE`로 받고, 둘 다 생략하면 `/run/secrets/neople_api_key`를 읽습니다.
- `DB_HOST`를 지정하고 비밀번호 입력을 둘 다 생략하면 `/run/secrets/db_password`를 읽습니다.
- 이미지에 스킬 계산 모듈이 있고 `SKILL_RATES_MODULE_DIR`를 생략하면 `/app/skill-rates`를 읽습니다.
- 기본 CMD는 API(`node dist/main.js`)입니다.

### 실행 중인 서버의 버전 조회

`GET /version`은 서비스명과 이미지에 고정한 제품 commit을 `{"service":"api","commit":"<40자리 SHA>"}`로 돌려줍니다.
`GET /health`는 200과 `{"status":"ok"}`로 HTTP 시작만 알립니다.
개발 배포의 readiness probe 경로는 `GET /ready`이며 성공 상태 코드는 200입니다.

### 컨테이너 검사

로컬 Podman 이미지로 이미지 실행 계약과 DB를 붙인 실행을 검사합니다. DB 검사는 [운영 app 이미지](../ops/README.md#서버-이미지)와 [worker 이미지](../worker/README.md#서버-이미지)도 함께 띄웁니다.

```sh
node apps/api/test-support/container-deployment.mjs dfragon-api:local
node apps/api/test-support/container-database.mjs dfragon-api:local dfragon-ops:local dfragon-worker:local
```
