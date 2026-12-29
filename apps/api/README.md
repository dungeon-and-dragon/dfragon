# DFragon API

공개 캐릭터 API와 선택 사항인 Discord 계정 API입니다. 운영 경로는 [운영 app](../ops/README.md), 캐릭터 목록과 배치 job은 [worker](../worker/README.md)에 있습니다.

## 코드 위치

진입 파일은 `src/main.ts`이고 빌드한 파일은 `dist/main.js`입니다.

| 경로 | 내용 |
| --- | --- |
| `src/domain/`, `src/application/` | 기능별 계산, 타입과 Service |
| `src/infrastructure/` | Neople, PostgreSQL, Discord 연결 |
| `src/presentation/http/` | 기능별 Controller와 DTO |
| `src/runtime/configuration.ts`, `src/runtime/application.ts` | 실행 설정과 외부 의존성 연결 |
| `src/runtime/api-app.ts`, `src/runtime/api-services.ts`, `src/runtime/routes/api.ts` | HTTP 앱, Service와 경로 등록 |

공통 HTTP 코드는 [`@dfragon/http-server`](../../packages/http-server/README.md), 점수 엔진과 worker 공용 코드는 [`@dfragon/server-core`](../../packages/server-core/README.md)에 있습니다.

## 준비할 입력

[`.env.example`](.env.example)을 앱의 `.env`로 복사해 채웁니다. 실제 secret은 Git 밖에서 관리하고, 로컬 개발과 테스트에는 실제 credential을 쓰지 않습니다.
공개 개발 API는 운영 Neople key를 공유하며 개발 전용 DB, 계정을 씁니다.

| 입력 | 필수 | 내용 |
| --- | --- | --- |
| `PORT` | 필수 | ASCII 십진 정수 1~65535 |
| `DFRAGON_DEPLOYMENT` | 개발 배포 | `dev`를 지정합니다. 운영 배포와 로컬 실행에서는 생략합니다 |
| `NEOPLE_API_KEY` 또는 `NEOPLE_API_KEY_FILE` | 필수 | Neople key 직접 입력 또는 key 파일의 절대 경로 |
| `NEOPLE_BUDGET_DB_HOST`, `NEOPLE_BUDGET_DB_PORT` | 필수 | 제품 DB와 분리한 Neople 조정 DB 주소와 포트 |
| `NEOPLE_BUDGET_DB_PASSWORD_FILE` 또는 `NEOPLE_BUDGET_DB_PASSWORD` | 필수 | [조정 DB 계정](../../packages/server-core/README.md#neople-조정-db-입력과-테스트)의 비밀번호 파일 절대 경로 또는 직접 입력 |
| `NEOPLE_BUDGET_SIGNAL_DIR` | 필수 | 중단 신호를 저장할 서비스별 쓰기 가능한 영구 디렉터리의 절대 경로 |
| `LOCAL_HTTPS_CERT_FILE`, `LOCAL_HTTPS_KEY_FILE`, `API_ORIGIN` | 로컬 개발 | [로컬 개발 명령](#로컬-개발-명령) 참고 |
| `SCORE_LIBRARY_FILE` | 선택 | 점수 엔진 라이브러리(macOS `libdnfscore.dylib`, Linux `libdnfscore.so`)의 절대 경로 |
| `SKILL_RATES_MODULE_DIR` | 선택 | 스킬 계산 모듈(`index.js`, `build-info.json`)이 있는 디렉터리의 절대 경로 |
| `PACKAGE_MARKET_URL` | 선택 | 패키지 시세 목록 JSON의 HTTP(S) 주소. 인증 정보, query, fragment는 제외합니다 |
| `PROFESSIONS_CATALOG_URL` | 선택 | 전문직업 카탈로그 JSON 주소. 기본값은 `https://dfragon.com/professions/professions.v1.json`입니다 |
| `DISCORD_WEB_ORIGIN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` 또는 `DISCORD_CLIENT_SECRET_FILE` | 선택 | [Discord 로그인 설정](#discord-로그인-설정) 참고 |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` 또는 `DB_PASSWORD_FILE` | 개발 배포 필수, 그 외 선택 | [DB와 migration](#db와-migration) 참고 |

Secret은 직접 입력과 `_FILE` 중 하나만 지정합니다. 빈 값은 허용하지 않습니다. 파일은 읽을 수 있는 UTF-8 파일의 절대 경로로 지정합니다.
로컬 점수 엔진과 스킬 계산 모듈은 [`@dfragon/models` 안내](../../packages/models/README.md)에 따라 준비합니다.

## DB와 migration

개발 배포에는 `DB_NAME=dfragon_dev`, `DB_USERNAME=dfragon_dev_api`와 나머지 DB 입력을 모두 지정합니다.
운영과 로컬에서는 제품 DB 입력 다섯 개를 모두 지정하거나 모두 생략합니다. Neople 조정 DB는 별도로 필요합니다.

제품 DB를 지정하면 API가 시작할 때 `public` schema에 migration을 적용합니다. 로컬에서 상태를 확인하고 적용하려면 같은 DB 설정으로 실행합니다.

```sh
pnpm --filter @dfragon/database db:migrate:status
pnpm --filter @dfragon/database db:migrate:deploy
```

Schema와 migration 파일, CLI는 [`@dfragon/database`](../../packages/database/README.md#빌드와-migration)에 있습니다.

## Discord 로그인 설정

Discord 로그인에는 제품 DB가 필요합니다. 로그인을 켜려면 다음 설정을 모두 준비합니다.

1. [Discord Developer Portal](https://discord.com/developers/applications)의 OAuth2 Redirects에 운영은 `https://dfragon.com/api/auth/discord/callback`, 개발은 `https://dev.dfragon.com/api/auth/discord/callback`을 등록합니다.
2. `DISCORD_WEB_ORIGIN`에는 해당 웹의 HTTPS origin을 넣습니다. `DISCORD_CLIENT_ID`는 숫자 1~20자리로, secret은 값이나 파일로 지정합니다.
3. 웹에서 같은 origin의 `/api/` 요청을 `/api` prefix 없이 API로 전달합니다. 프록시에서 계정 응답을 캐시하지 않고 요청 query, cookie와 응답의 `Location`, `Set-Cookie`를 로그에 남기지 않습니다.

## 로컬 개발 명령

`PORT=3443`, `API_ORIGIN=https://localhost:3443`을 지정합니다. `LOCAL_HTTPS_CERT_FILE`과 `LOCAL_HTTPS_KEY_FILE`에는 신뢰한 localhost 인증서와 키의 절대 경로를 넣습니다.
별도 Node client는 `NODE_EXTRA_CA_CERTS`에 개발 CA의 공개 인증서를 지정합니다. 브라우저는 OS 인증서 신뢰를 씁니다. TLS 검증을 끄지 않습니다.

```sh
pnpm --filter @dfragon/api dev
```

`dev`는 빌드 후 앱의 `.env`를 읽습니다. 환경 변수를 직접 지정할 때는 다음 두 명령을 차례로 실행합니다.

```sh
pnpm --filter @dfragon/api build
pnpm --filter @dfragon/api start
```

## 테스트

```sh
pnpm --filter @dfragon/api test
```

`test`는 빌드를 포함합니다. `packages/models/score-engine/`에 엔진 라이브러리가 없으면 실제 엔진을 연 상세 응답 확인만 건너뜁니다.
Discord 계정 통합 테스트를 실행하려면 로컬 PostgreSQL에 DB `discord_accounts_test`, 계정 `account_test`, 합성 비밀번호 `synthetic`을 준비합니다.
해당 DB에 migration을 적용한 뒤 `DFRAGON_TEST_ACCOUNTS_PORT`에 접속 포트를 넣어 `test`를 실행합니다.
Discord 요청에는 테스트 대역을 씁니다.

변경 범위별 명령 조합은 [Native validation](../../scripts/README.md#native-validation)을 따릅니다. 로컬 성공은 실제 DNS, TLS 검증을 대신하지 않습니다.

## 서버 이미지

인프라 빌드 노드가 운영 `api`는 제품 `main` 이력에서, 개발 `api-dev`는 원격 `dev` 이력에서 고른 commit으로 각각 이미지를 빌드합니다. 개발 배포에는 전용 Semaphore integration `deploy-api-dev`를 씁니다.
빌드와 배포 입력은 [인프라 fleet 안내](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포)에 있습니다.

로컬 빌드는 [엔진 라이브러리를 직접 빌드해](../../packages/models/README.md) `packages/models/score-engine/libdnfscore.so`에 둔 뒤 실행합니다. 엔진 파일이 없으면 빌드에 실패합니다.
Apple Silicon Mac에서는 `~/.config/containers/containers.conf`의 `[machine]`에 `provider = "applehv"`, `rosetta = true`를 두고 `podman machine`을 만듭니다.

```sh
podman build --platform linux/amd64 --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" -f apps/api/Dockerfile -t dfragon-api:local .
```

`SOURCE_COMMIT`은 선택 입력입니다. 비밀값은 빌드 인자나 Dockerfile `ENV`로 넣지 않습니다.

이미지는 UID/GID `1000:1000`으로 실행하며 다음 입력을 받습니다.

- `PORT`(운영은 3000)는 반드시 지정합니다. `EXPOSE 3000`은 기본값이 아닙니다.
- Neople key는 직접 입력이나 `_FILE`로 받고, 둘 다 생략하면 `/run/secrets/neople_api_key`를 읽습니다.
- `DB_HOST`를 지정하고 비밀번호 입력을 둘 다 생략하면 `/run/secrets/db_password`를 읽습니다.
- 이미지에 스킬 계산 모듈이 있고 `SKILL_RATES_MODULE_DIR`를 생략하면 `/app/skill-rates`를 읽습니다.
- 기본 CMD는 API(`node dist/main.js`)입니다.

### 실행 중인 서버의 버전 조회

이미지의 제품 commit은 `GET /version`으로 확인합니다. 서버 시작은 `GET /health`, 개발 배포의 readiness는 `GET /ready`로 확인합니다.

### 컨테이너 검사

로컬 Podman 이미지로 기본 실행과 PostgreSQL 연결을 검사합니다. DB 검사는 [운영 app 이미지](../ops/README.md#서버-이미지)와 [worker 이미지](../worker/README.md#서버-이미지)도 함께 띄웁니다.

```sh
node apps/api/test-support/container-deployment.mjs dfragon-api:local
node apps/api/test-support/container-database.mjs dfragon-api:local dfragon-ops:local dfragon-worker:local
```
