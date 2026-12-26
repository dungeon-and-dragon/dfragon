# Internal

저장소 소유자만 쓰는 운영 화면 정적 사이트입니다. `internal.dfragon.com`에 올립니다.

## 실행과 검증

저장소 루트에서 실행합니다.

```sh
pnpm --filter @dfragon/internal dev
pnpm --filter @dfragon/internal test
pnpm --filter @dfragon/internal lint
pnpm --filter @dfragon/internal build
pnpm --filter @dfragon/internal preview
```

`build`는 `tsc -b`와 Vite production build를 포함하므로 `typecheck`를 따로 실행할 필요가 없습니다. `pnpm verify`는 이 앱의 `test`, `build`를 실행합니다. 산출물은 `dist`에 생깁니다.

`dev` 서버(`http://localhost:5174/`)는 `/api/*` 요청을 경로를 바꾸지 않고 로컬 운영 app(`http://localhost:3444`)으로 넘깁니다. 다른 포트로 띄운 운영 app을 부르려면 `OPS_PORT`를 줍니다. 운영 app은 `PORT`와 DB 설정을 넣어 띄웁니다([운영 app 입력](../ops/README.md)).

```sh
OPS_PORT=3544 pnpm --filter @dfragon/internal dev
```

전문직업 화면을 로컬에서 확인하려면 `DFRAGON_PROFESSIONS_DIR`에 `professions.v1.json`이 있는 폴더를 지정합니다.

## 이미지

[`Dockerfile`](Dockerfile)이 `dist`를 [`Caddyfile`](Caddyfile)의 Caddy가 내주는 이미지로 만듭니다. 빌드한 commit은 `SOURCE_COMMIT` 빌드 인자로 받아 `/app/build-info.json`에 남깁니다. 저장소 root에서 배포와 같은 제약으로 띄워 확인합니다.

```sh
podman build --platform linux/amd64 --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" -f apps/internal/Dockerfile -t dfragon-internal:local .
podman run --rm --read-only --user 1000:1000 --cap-drop ALL --tmpfs /tmp -p 8080:8080 dfragon-internal:local
```

## 코드 위치

다른 폴더는 `#ops-api/*`, `#ops-components/*`, `#ops-testing/*`, `src/` 바로 아래 파일은 `#ops-app/*` alias로 가져옵니다.
Alias 원본은 `tsconfig.paths.json`이며, 같은 폴더의 파일만 `./` 상대 경로로 가져옵니다.

- `src/pages.ts`: 주소마다 열 페이지(운영, 실험실 후보, 패치 스킬, 경매 보주)를 정합니다.
- `src/OpsScreen.tsx`: 헤더 아래에 운영 페이지(수집 대기열, job 목록과 상세, 타임라인 queue, 클리어 집계, 실험실 아이템 탭), 실험실 후보 페이지, 패치 스킬 페이지, 경매 보주 페이지 중 하나를 둡니다.
- `src/ops-queries.ts`: 1초마다 다시 읽는 조회와 실행, 정지, 되돌리기, 실험실 아이템, 재화, 후보, 패치 스킬, 경매 보주의 조회, 저장 요청과 스킬 창 데이터 조회를 둡니다.
- `src/api/`: 운영 API와 `/skilltab/` 스킬 창 데이터의 요청 함수와 응답 schema를 둡니다.
- `src/components/`: 화면의 표, 상세, 팝오버와 스타일을 둡니다.
- `src/patch-skill-rows.ts`: 패치 스킬 표의 행에 스킬 아이콘과 습득 레벨을 잇고 정렬합니다.
- `src/format.ts`: 시각, 걸린 시간, 스케줄, 결과 요약 표시 함수를 둡니다.
- `src/run-args.ts`: 인자 schema로 입력 칸을 정하고 입력값을 인자로 바꿉니다.
- `src/testing/`: 테스트 setup과 운영 API를 흉내 내는 fake를 둡니다.
