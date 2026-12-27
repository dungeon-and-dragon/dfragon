# @dfragon/server-core

API의 점수 엔진, 클리어 통계와 API, 캐릭터 수집 worker가 함께 쓰는 캐릭터 상세, 공용 아이템, 타임라인 코드입니다.
API와 worker는 `"@dfragon/server-core": "workspace:*"`로 파일 단위 export를 씁니다.
이 package는 `apps/` 아래 앱, `@dfragon/http-server`, `hono`를 import하지 않습니다.

## 코드 위치

`src/`는 API와 같은 계층 폴더 `domain/`, `application/`, `infrastructure/`로 나누고, `src/` 바로 아래에는 다른 파일을 두지 않습니다.
계층 사이의 import 방향, 계층 밖 파일, domain과 application의 `@dfragon/database`, `@dfragon/neople` 값 import는 `pnpm lint`가 막습니다.

기능 폴더(`domain/<기능>/`, `application/<기능>/`, `infrastructure/<기술>/`)에는 `index.ts`를 둡니다(ADR 0070).
`index.ts`는 폴더 밖에서 쓰는 이름만 `export { 이름 } from './파일.js'`로 다시 내보냅니다.
폴더 밖에 내보낼 이름이 없는 폴더에는 `index.ts`를 두지 않습니다.
폴더 밖에서는 `'#application/<기능>/index.js'`처럼 `index.js`만 import하고, 같은 폴더 안의 파일끼리는 직접 import합니다.
`application/<기능>/repository.ts`, `ports.ts`는 `index.ts`가 다시 내보내지 않고, infrastructure와 앱의 runtime이 파일을 직접 import합니다.
계층 폴더 바로 아래의 파일은 파일을 직접 import합니다.
자기 폴더 밖의 파일은 `#domain/*`, `#application/*`, `#infrastructure/*` alias로 가져오고 `.js` 확장자를 적습니다.
같은 폴더의 파일만 `./파일.js`로 가져옵니다.

앱은 `src/` 안의 경로에 `.js`를 붙여 import합니다.

```ts
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { createScoreEngine } from '@dfragon/server-core/infrastructure/score/index.js'
```

앱의 domain과 application은 `@dfragon/server-core/infrastructure/`를 import하지 못합니다.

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

`createPostgresNeopleBudget`은 `NEOPLE_BUDGET_DB_HOST`, `NEOPLE_BUDGET_DB_PORT`와 `NEOPLE_BUDGET_DB_PASSWORD_FILE` 또는 `NEOPLE_BUDGET_DB_PASSWORD` 중 하나를 받습니다.
DB 이름은 `dfragon_neople_budget`이고 서비스 `api`, `api-dev`, `worker`의 로그인은 각각 `neople_budget_api`, `neople_budget_dev`, `neople_budget_worker`입니다.

서비스마다 별도의 쓰기 가능한 영구 디렉터리를 마운트하고 절대 경로를 `NEOPLE_BUDGET_SIGNAL_DIR`로 지정합니다.
재시작하거나 이미지를 교체해도 같은 디렉터리를 사용합니다.

세 계정의 통합 테스트는 격리된 로컬 PostgreSQL에 조정 DB를 초당 10건, 동시 2건으로 설치한 뒤 실행합니다.
접속 주소는 127.0.0.1이고 각 계정의 테스트용 비밀번호는 `synthetic`입니다.
포트를 지정하지 않으면 이 테스트는 건너뜁니다.

```sh
NEOPLE_BUDGET_TEST_PORT=5432 pnpm --filter @dfragon/server-core test
```
