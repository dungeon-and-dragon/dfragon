# @dfragon/server-core

API와 worker의 공용 서버 패키지입니다. 두 앱의 `dependencies`에 `"@dfragon/server-core": "workspace:*"`를 지정합니다.

## 코드 위치

`src/domain/`, `src/application/`, `src/infrastructure/`에 공용 코드를 둡니다.
HTTP 경로와 실행 설정은 각 앱에 있습니다. 공개 경로는 [`package.json`](package.json)의 `exports`에서 확인합니다.

## 테스트 fixture

점수 fixture helper(`test/score-fixtures.ts`)와 `test/fixtures/`는 이 package에 한 벌만 둡니다.
앱의 테스트는 `build:test`로 만든 helper를 `@dfragon/server-core/test/score-fixtures.js`로 import합니다.
`packages/models/score-engine/`에 엔진 라이브러리가 없으면 실제 엔진 계산과 점수 worker를 띄운 종료 확인만 건너뜁니다.

## 검증

```bash
pnpm --filter @dfragon/server-core test
pnpm --filter @dfragon/server-core lint
```

`test`는 `@dfragon/lib`, `@dfragon/database`, `@dfragon/neople`과 이 package를 build한 뒤 `test/*.test.ts`를 compile해 실행합니다.

## Neople 조정 DB 입력과 테스트

[조정 DB](../database/README.md#neople-조정-db)의 `NEOPLE_BUDGET_DB_HOST`와 `NEOPLE_BUDGET_DB_PORT`를 지정합니다. 비밀번호는 `NEOPLE_BUDGET_DB_PASSWORD_FILE` 또는 `NEOPLE_BUDGET_DB_PASSWORD` 중 하나로 지정합니다.
DB 이름은 `dfragon_neople_budget`이고 서비스 `api`, `api-dev`, `worker`의 로그인은 각각 `neople_budget_api`, `neople_budget_dev`, `neople_budget_worker`입니다.

서비스마다 별도의 쓰기 가능한 영구 디렉터리를 마운트하고 절대 경로를 `NEOPLE_BUDGET_SIGNAL_DIR`로 지정합니다.
재시작하거나 이미지를 교체해도 같은 디렉터리를 사용합니다.

세 계정의 통합 테스트는 격리된 로컬 PostgreSQL에 조정 DB를 초당 10건, 동시 2건으로 설치한 뒤 실행합니다.
접속 주소는 127.0.0.1이고 각 계정의 테스트용 비밀번호는 `synthetic`입니다.
포트를 지정하지 않으면 이 테스트는 건너뜁니다.

```sh
NEOPLE_BUDGET_TEST_PORT=5432 pnpm --filter @dfragon/server-core test
```
