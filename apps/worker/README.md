# DFragon worker

캐릭터 목록과 배치 job을 처리하는 worker입니다.

## 코드 위치

진입 파일은 `src/main.ts`, 빌드 결과는 `dist/main.js`입니다. [API](../api/README.md#코드-위치)와 달리 `presentation/`이 없습니다. 공용 코드는 [`@dfragon/server-core`](../../packages/server-core/README.md)에 있습니다.

- `src/runtime/collector-configuration.ts`, `src/runtime/run-character-collector.ts`에 실행 설정과 시작 코드가 있습니다.
- `src/application/character-collection/`과 `src/application/timeline-sync/`에 캐릭터 목록과 타임라인 처리가 있습니다.
- Job 정의는 `src/application/jobs/`, 예약은 `src/infrastructure/jobs/`, 등록은 `src/runtime/worker-jobs.ts`에 있습니다.

## 입력

| 입력 | 필수 | 내용 |
| --- | --- | --- |
| `SERIASHOP_DISCORD_WEBHOOK_URL_FILE` | 선택 | 점검과 신규 링크 알림용 Discord 웹훅 URL 파일의 절대 경로 |
| `CHARACTER_IMPORT_FILES` | 필수 | 캐릭터 목록 파일의 절대 경로. 여러 개면 쉼표로 잇습니다 |
| `NEOPLE_API_KEY` 또는 `NEOPLE_API_KEY_FILE` | 필수 | Neople key 직접 입력 또는 key 파일의 절대 경로 |
| `NEOPLE_BUDGET_DB_HOST`, `NEOPLE_BUDGET_DB_PORT` | 필수 | 제품 DB와 분리한 Neople 조정 DB 주소와 포트 |
| `NEOPLE_BUDGET_DB_PASSWORD_FILE` 또는 `NEOPLE_BUDGET_DB_PASSWORD` | 필수 | `neople_budget_worker` 계정 비밀번호 파일의 절대 경로 또는 직접 입력 |
| `NEOPLE_BUDGET_SIGNAL_DIR` | 필수 | 중단 신호를 저장할 worker 전용 쓰기 가능한 영구 디렉터리의 절대 경로 |
| `CHARACTER_COLLECTOR_REQUESTS_PER_SECOND` | 선택 | worker 전체의 초당 Neople 요청 수. 최대 50이며 없으면 5입니다 |
| `CHARACTER_COLLECTOR_CONCURRENCY` | 선택 | worker 전체의 동시 Neople 요청 수(1~1024). 없으면 1입니다 |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` 또는 `DB_PASSWORD_FILE` | 필수 | [API의 DB 입력](../api/README.md#db와-migration)과 같습니다 |

환경 변수를 지정한 뒤 루트에서 실행합니다. 로컬 검증에는 테스트용 입력만 씁니다.

```sh
pnpm --filter @dfragon/worker build
pnpm --filter @dfragon/worker start
```

## 검증

```bash
pnpm --filter @dfragon/worker test
pnpm --filter @dfragon/worker lint
```

`test`는 의존 package와 이 workspace를 build한 뒤 `test/*.test.ts`를 compile해 실행합니다.

## 서버 이미지

운영 서비스 `collector`는 제품 `main` 이력의 commit으로 worker 이미지를 빌드합니다.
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
점검 중 재시작 테스트는 [조정 DB 테스트 설정](../../packages/server-core/README.md#neople-조정-db-입력과-테스트)에 맞춰 준비한 로컬 PostgreSQL의 포트도 지정합니다.

```sh
DFRAGON_TEST_WORKER_DATABASE_PORT=5432 NEOPLE_BUDGET_TEST_PORT=5432 pnpm --filter @dfragon/worker test
```
