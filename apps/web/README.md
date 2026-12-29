# Web

DFragon 웹 앱의 운영 주소는 [dfragon.com](https://dfragon.com), 개발 주소는 [dev.dfragon.com](https://dev.dfragon.com)입니다.

## 실행과 검증

저장소 루트에서 실행합니다.

```sh
pnpm --filter @dfragon/web dev
pnpm --filter @dfragon/web test
pnpm --filter @dfragon/web lint
pnpm --filter @dfragon/web build
pnpm --filter @dfragon/web preview
```

`build`는 `tsc -b`와 Vite production build를 포함하므로 `typecheck`를 따로 실행할 필요가 없습니다. `pnpm verify`는 Web의 `test`, `build`를 실행합니다. 산출물은 `.output`에 생기며, `.output/server/index.mjs`가 서버이고 `.output/public`이 정적 파일입니다.

`dev`와 `build`는 먼저 [`prepare-ocr-assets.mjs`](scripts/prepare-ocr-assets.mjs)로 OCR 모델과 ONNX Runtime WASM을 `public/ocr`에 만듭니다(Git에서 제외). 처음 checkout할 때 [`@dfragon/models` 받기](../../packages/models/README.md#받기)의 `ocr-finetuned` submodule을 받아야 하며, 받지 않으면 두 명령이 실패합니다.

로컬 개발 서버(`http://localhost:5173/`)는 `DFRAGON_LOCAL_API`를 생략하거나 `stub`으로 지정하면 API 대역을 씁니다. 로컬 API나 Neople 키 없이 전체 서버에서 `캐릭터`를 검색하고 `캐릭터1`, `캐릭터2`의 상세 화면을 확인할 수 있습니다.

서버 렌더링과 브라우저 요청에 공개 개발 API(`https://dev.dfragon.com/api/`)를 쓰려면 다음 명령을 실행합니다.

```sh
DFRAGON_LOCAL_API=dev pnpm --filter @dfragon/web dev
```

로컬 `dev`에서는 배포용 `DFRAGON_API_ORIGIN`을 쓰지 않습니다. `preview`에는 개발 서버의 API 프록시가 없으므로 검색은 `dev`에서 확인합니다. 첫 붙여넣기 때 개발 서버가 페이지를 다시 읽으면 한 번 더 붙여 넣습니다.

| 로컬 개발 입력 | 경로와 형식 |
| --- | --- |
| `DFRAGON_SKILLTAB_DIR` | `/skilltab/` 데이터 폴더. [스킬 창 schema](src/entities/catalog/model/skill-window.ts), [서약 schema](src/entities/catalog/model/oath-catalog.ts) 참고 |
| `DFRAGON_PROFESSIONS_DIR` | `professions.v1.json`이 있는 폴더 |
| `DFRAGON_DUNGEON_LIFE_CATALOG` | 소유자가 따로 준비한 `catalog.v1.json`의 절대 경로 |

아카이브의 `/closed/*`는 `https://dfragon.com/closed/*`에 연결합니다. 던전앤라이프의 `/closed/dungeon-life/catalog.v1.json`은 다음과 같이 지정합니다.

```sh
DFRAGON_DUNGEON_LIFE_CATALOG=/absolute/path/catalog.v1.json pnpm --filter @dfragon/web dev
```

## 배포

운영 `web`은 제품 `main` 이력의 commit으로 빌드합니다. 개발 `web-dev`는 원격 `dev` 이력의 40자리 commit을 전용 Semaphore integration `deploy-web-dev`로 배포합니다.
명령과 입력은 [인프라 fleet 안내](https://github.com/dungeon-and-dragon/dfragon-infra/blob/main/fleet/README.md#배포)와 [API 서버 이미지](../api/README.md#서버-이미지)에서 확인합니다. PR 화면은 로컬 `dev`나 `build` 후 `preview`로 확인합니다.

### 웹 이미지

[`Dockerfile`](Dockerfile)이 `.output`을 Node로 띄우는 이미지를 만듭니다. 서버는 `PORT`(기본 8080)에서 듣고, 서버 렌더링이 부를 API 주소를 `DFRAGON_API_ORIGIN`으로 받습니다. 서버 process 수는 `NITRO_CLUSTER_WORKERS`(이미지 기본 1)로 받습니다. 빌드에는 `ocr-finetuned` submodule이 있어야 합니다. `SOURCE_COMMIT` 빌드 인자로 받은 commit은 서버 이미지의 `/app/build-info.json`에 기록합니다. 저장소 root에서 배포와 같은 제약으로 띄워 확인합니다.

```sh
podman build --platform linux/amd64 --build-arg SOURCE_COMMIT="$(git rev-parse HEAD)" -f apps/web/Dockerfile -t dfragon-web:local .
podman run --rm --read-only --user 1000:1000 --cap-drop ALL --tmpfs /tmp -e DFRAGON_API_ORIGIN=https://api.dfragon.com -p 8080:8080 dfragon-web:local
```

## 코드 위치

- `src/app/`에 진입 파일, 라우터와 전역 CSS를 둡니다. `src/pages/<화면>/`에는 라우트 진입 컴포넌트(`*Page.tsx`)와 화면 본체(`*Screen.tsx`)를 둡니다.
- 여러 화면에서 쓰는 UI는 `src/widgets/`, 사용자 동작은 `src/features/`, 도메인별 schema와 조회는 `src/entities/`에 있습니다.
- 각 슬라이스는 `ui/`, `api/`, `model/`, `lib/`로 나눕니다. 테스트와 story용 fixture와 MSW handler는 `api/`에 둡니다.
- 공용 UI, API, 설정, 자산은 `src/shared/`, Vitest 설정과 테스트 도구는 `src/testing/`에 있습니다.
- 이벤트 보상 입력은 `public/data/event-rewards.v1.json`입니다. 형식은 [이벤트 보상 schema](src/entities/catalog/model/event-rewards.ts)를 따릅니다.

## 글꼴과 고지

서드파티 고지는 화면에 링크하지 않고 빌드 산출물의 `notices`에 둡니다. 배포하면 `https://dfragon.com/notices/` 아래에서 볼 수 있습니다.

- `notices/THIRD-PARTY.txt`: 번들 입력 package의 license와 NOTICE
- `notices/client/`: 글꼴(IBM Plex Sans KR, Monoplex KR)과 Lucide 아이콘 고지
- `notices/site/NOTICE.md`: Neople Open API 로고(컬러, 회색)의 출처, 권리([원본](NOTICE.md))
- `ocr/`: OCR 모델과 ONNX Runtime의 license, NOTICE
