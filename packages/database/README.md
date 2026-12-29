# @dfragon/database

API, worker, 운영 app(`apps/ops`)과 `@dfragon/server-core`가 쓰는 PostgreSQL 설정 읽기, Prisma 설정, 시작 때 migration 적용과 migration CLI를 담은 package입니다.
`prisma`, `@prisma/client`, `@prisma/adapter-pg`(모두 7.10.1) 의존성을 이 package가 갖고, 소비 workspace는 `"@dfragon/database": "workspace:*"`로 공개 export만 씁니다.
이 package는 `apps/api`를 import하지 않습니다. 동작은 [API README의 DB와 migration](../../apps/api/README.md#db와-migration)을 따릅니다.

## 공개 export

공개 export와 입력, 결과 타입의 원본은 `src/index.ts`입니다. `createDatabaseClient`로 만든 client는 끝낼 때 호출자가 `$disconnect()`를 부릅니다.

## 연결 URL

`src/prisma.config.ts`가 `readDatabaseConfiguration`으로 DB 입력을 읽고 계정, 비밀번호, DB 이름을 URL 인코딩해 `datasource.url`을 만듭니다.
Prisma 7.10.1의 CLI는 연결 URL 전체를 schema engine의 명령 인자로 넘기므로, migration이 도는 몇 초 동안 그 프로세스의 명령 인자에 비밀번호가 보입니다(ADR 0014).

## 빌드와 migration

`build`는 `@dfragon/lib`를 먼저 빌드하고 `prisma generate`로 `src/generated/prisma`에 client를 만든 뒤 `tsc`로 `dist`를 만듭니다. 생성한 client는 커밋하지 않고, DB 설정 없이도 빌드됩니다.
Schema는 `prisma/schema.prisma`, migration은 `prisma/migrations/<이름>/migration.sql`입니다. 새 `migration.sql`은 `BEGIN;`과 `COMMIT;`으로 감쌉니다.
Migration CLI는 API의 `apps/api/.env`에서 DB 설정을 읽습니다.

```sh
pnpm --filter @dfragon/database db:migrate:dev --name add_example
pnpm --filter @dfragon/database db:migrate:status
pnpm --filter @dfragon/database db:migrate:deploy
pnpm --filter @dfragon/database db:migrate:reset
```

`dev`와 `reset`은 로컬 DB에만 씁니다. 운영은 API가 시작할 때 `deploy`와 같은 명령을 실행합니다.
운영 이미지 안에서는 pnpm 없이 `node node_modules/@dfragon/database/dist/cli.js <prisma 명령>`으로 같은 설정의 Prisma 명령을 실행합니다.
실패한 migration은 `migrate status`로 이름을 확인하고 `migrate resolve --rolled-back <migration 이름>`으로 기록을 정리한 뒤 고친 이미지를 다시 배포합니다.

## 검증

`pnpm --filter @dfragon/database test`는 package를 빌드한 뒤 `test/*.test.mjs`를 실행합니다.
시작 때 migration과 테이블은 [`container-database.mjs`](../../apps/api/test-support/container-database.mjs)로 확인합니다.

## 고지

이 package는 제3자 코드나 생성 데이터를 담지 않아 `@dfragon/lib`처럼 고지를 복사하지 않습니다.
`prisma`와 그 전이 의존성의 라이선스 원문은 API, worker, 운영 app 이미지의 `node_modules`에 패키지와 함께 들어갑니다.

## Neople 조정 DB

제품 DB migration과 별도로 빈 `dfragon_neople_budget` DB에 한 번 설치합니다.
인프라에서 서비스별 로그인 `neople_budget_api`, `neople_budget_dev`, `neople_budget_worker`와 운영자 전용 `neople_budget_operator`를 먼저 준비합니다.
소유자로 접속한 psql에서 초당 시작 수와 동시 실행 상한을 지정합니다.
아래 값은 로컬 테스트 예시입니다.

```sh
psql -X -d dfragon_neople_budget -v starts_per_second=100 -v max_in_flight=32 -f packages/database/neople-budget/install.sql
```

설치 직후 로컬 테스트 DB에서만 superuser로 권한과 만료 복구를 검증합니다.

```sh
psql -X -d dfragon_neople_budget -f packages/database/test/neople-budget.test.sql
```

로컬 테스트 DB에서 두 서비스 계정의 비밀번호를 `synthetic`으로 설정하고 다음 명령으로 동시 획득을 검증합니다.

```sh
NEOPLE_BUDGET_TEST_PORT=5432 pnpm --filter @dfragon/database test
```

키 인증 거절 복구 전후의 서비스 조치는 [인프라의 Neople 조정 DB 안내](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#neople-조정-db)를 따릅니다.
보류한 중단 신호를 모두 반영하고 유효한 lease가 없을 때 운영자 계정으로 아래 SQL을 실행합니다.
`recover_key()`는 유효한 lease가 있으면 실패합니다. 성공하면 `key_rejected`만 해제하고 제한 응답으로 시작한 60초 대기는 유지합니다.

```sh
psql -X -v ON_ERROR_STOP=1 -U neople_budget_operator -d dfragon_neople_budget -c 'SELECT neople_budget.recover_key()'
```
