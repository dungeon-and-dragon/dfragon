# DFragon worker

`apps/worker`는 캐릭터 수집 worker입니다. 캐릭터 목록 파일에 있는 캐릭터의 기본 정보를 DB에 쌓고, 배치 job도 돌립니다.
자기 이미지(`apps/worker/Dockerfile`)로 빌드하며, 진입 파일은 `dist/main.js`입니다.

## 코드 위치

`src/`는 API와 같은 계층 폴더로 나눕니다(ADR 0047, ADR 0057). HTTP 경로가 없어 `presentation/`은 두지 않습니다.
`src/` 바로 아래에는 진입 파일 `main.ts`와 네 계층 폴더(`domain/`, `application/`, `infrastructure/`, `runtime/`)만 둡니다.
계층 사이의 import 방향과 계층 밖 파일, `apps/api` import는 `pnpm lint`가 막습니다.
API와 함께 쓰는 코드는 [`@dfragon/server-core`](../../packages/server-core/README.md)에 있습니다.

기능 폴더(`domain/<기능>/`, `application/<기능>/`, `infrastructure/<기술>/`)에는 `index.ts`를 둡니다(ADR 0070).
`index.ts`는 폴더 밖에서 쓰는 이름만 `export { 이름 } from './파일.js'`로 다시 내보냅니다.
폴더 밖에서는 `'#application/<기능>/index.js'`처럼 `index.js`만 import하고, 같은 폴더 안의 파일끼리는 직접 import합니다.
`application/<기능>/repository.ts`, `ports.ts`는 `index.ts`가 다시 내보내지 않고, infrastructure와 runtime이 파일을 직접 import합니다.
계층 폴더 바로 아래의 파일과 `src/runtime/`은 파일을 직접 import합니다.
자기 폴더 밖의 파일은 `#domain/*`, `#application/*`, `#infrastructure/*`, `#runtime/*` alias로 가져오고 `.js` 확장자를 적습니다.
같은 폴더의 파일만 `./파일.js`로 가져옵니다.

Job 정의와 실행 흐름은 `src/application/jobs/`, 예약은 `src/infrastructure/jobs/`, 실행 이력 DB adapter는 `src/infrastructure/database/`에 있고, worker가 돌릴 job은 `src/runtime/worker-jobs.ts`에 등록합니다.
worker가 돌리는 기능은 HTTP 경로가 없어 Controller와 DTO 없이 Service와 Repository만 두고, job 정의(`defineJob`)의 `run`이 Service를 부릅니다.
worker 기능의 Service는 `src/application/ranking-stats/stats-jobs.ts`처럼 해당 use case 파일에 둡니다.
캐릭터 목록 수집 Service, Repository interface와 port는 `src/application/character-collection/`, Neople과 DB adapter는 `src/infrastructure/neople/character-collection.ts`, `src/infrastructure/database/character-collection.ts`, 파일 읽기는 `src/infrastructure/files/character-collection.ts`에 있습니다.
Worker 설정과 연결은 `src/runtime/collector-configuration.ts`, `src/runtime/character-collector.ts`에 있고, 시작 함수 `runCharacterCollector`는 `src/runtime/run-character-collector.ts`에 있습니다.
Worker의 Neople 요청 속도 제한과 동기화 요청 우선순위는 `src/infrastructure/neople/request-priority.ts`에 있습니다.
요청 테이블의 타임라인 동기화 요청을 집어 처리하는 Service는 `src/application/timeline-sync/`, DB adapter는 `src/infrastructure/database/timeline-sync-request.ts`, 연결은 `src/runtime/timeline-sync.ts`에 있습니다.

## 입력

| 입력 | 필수 | 내용 |
| --- | --- | --- |
| `SERIASHOP_DISCORD_WEBHOOK_URL_FILE` | 선택 | 점검과 신규 링크 알림용 Discord 웹훅 URL 파일의 절대 경로 |
| `CHARACTER_IMPORT_FILES` | 필수 | 캐릭터 목록 파일의 절대 경로. 여러 개면 쉼표로 잇습니다 |
| `NEOPLE_API_KEY` 또는 `NEOPLE_API_KEY_FILE` | 필수 | 운영 Neople key 직접 입력 또는 key 파일의 절대 경로 |
| `NEOPLE_BUDGET_DB_HOST`, `NEOPLE_BUDGET_DB_PORT` | 필수 | 제품 DB와 분리한 Neople 조정 DB 주소와 포트 |
| `NEOPLE_BUDGET_DB_PASSWORD_FILE` 또는 `NEOPLE_BUDGET_DB_PASSWORD` | 필수 | `neople_budget_worker` 계정 비밀번호 파일의 절대 경로 또는 직접 입력 |
| `NEOPLE_BUDGET_SIGNAL_DIR` | 필수 | 중단 신호를 저장할 worker 전용 쓰기 가능한 영구 디렉터리의 절대 경로 |
| `CHARACTER_COLLECTOR_REQUESTS_PER_SECOND` | 선택 | worker 전체의 초당 Neople 요청 수. 최대 50이며 없으면 5입니다 |
| `CHARACTER_COLLECTOR_CONCURRENCY` | 선택 | worker 전체의 동시 Neople 요청 수(1~1024). 없으면 1입니다 |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` 또는 `DB_PASSWORD_FILE` | 필수 | [API의 DB 입력](../api/README.md#db와-migration)과 같습니다 |

## 검증

```bash
pnpm --filter @dfragon/worker test
pnpm --filter @dfragon/worker lint
```

`test`는 의존 package와 이 workspace를 build한 뒤 `test/*.test.ts`를 compile해 실행합니다.

## 서버 이미지

worker 이미지는 운영자가 고른 main commit을 인프라의 빌드 노드가 빌드해 배포합니다.
빌드, 배포 절차는 [인프라 fleet 안내](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포)를 따릅니다.

```sh
podman build --platform linux/amd64 --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" -f apps/worker/Dockerfile -t dfragon-worker:local .
```

이미지는 UID/GID `1000:1000`으로 실행하며 migration을 적용하지 않습니다.
`DB_HOST`를 지정하고 비밀번호 입력을 둘 다 생략하면 `/run/secrets/db_password`를 읽습니다.
Neople key 입력을 둘 다 생략하면 `/run/secrets/neople_api_key`를 읽습니다.
실제 PostgreSQL을 붙인 검사는 [API 컨테이너 검사](../api/README.md#컨테이너-검사)가 API 이미지와 함께 실행합니다.

### 요청 테이블과 점검 통합 테스트

제품 migration을 적용한 별도 로컬 테스트 DB `worker_test`와 같은 이름의 전용 계정, 합성 비밀번호 `synthetic`을 사용합니다.
다른 worker가 사용하지 않고 타임라인 요청과 활성 점검 기록이 없는 DB에서 실행합니다.
점검 중 재시작 테스트는 [조정 DB 테스트 설정](../../packages/server-core/README.md)에 맞춰 준비한 로컬 PostgreSQL의 포트도 지정합니다.

```sh
DFRAGON_TEST_WORKER_DATABASE_PORT=5432 NEOPLE_BUDGET_TEST_PORT=5432 pnpm --filter @dfragon/worker test
```
