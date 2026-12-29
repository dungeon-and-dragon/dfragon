# @dfragon/models

OCR 모델만 Git submodule로 받습니다. 점수 엔진과 스킬 계산 모듈은 각각 lock 파일에 고정한 commit으로 따로 빌드합니다.

| 경로 | 내용 | 원본 | 소비 |
| --- | --- | --- | --- |
| `ocr-finetuned/` | OCR 파인튜닝 모델 `model.onnx`, 사전 `characters.txt`와 출처, 변경 고지 `NOTICE` | [dfragon-ocr-models](https://github.com/dungeon-and-dragon/dfragon-ocr-models), Apache-2.0 | Web `apps/web/ocr-model.config.mjs`, Web `prepare:ocr-assets` |
| `score-engine.lock.json` | API 이미지에 넣을 장비 점수, 버프 점수 엔진의 소스 commit, `VERSION`, `BUNDLE` | 소유자가 따로 준비하는 점수 엔진 | 인프라 빌드 노드의 API, worker 이미지 빌드 |
| `score-engine/` | lock의 엔진으로 빌드한 `libdnfscore.so`(Linux x64)나 로컬용 `libdnfscore.dylib`(macOS arm64), `dnfscore.dll`(Windows x64). Git이 추적하지 않습니다 | 위 lock의 엔진 commit | API 이미지(`apps/api/Dockerfile`), `@dfragon/server-core`와 API 테스트 |
| `skill-rates.lock.json` | API 이미지에 넣을 스킬 계산 모듈의 소스 `commit`, `version` | 소유자가 따로 준비하는 스킬 계산 모듈 저장소 | 인프라 빌드 노드의 API 이미지 빌드 |
| `skill-rates/` | lock의 모듈로 빌드한 `index.js`, `build-info.json`. Git은 빈 폴더를 지키는 `.gitkeep`만 추적합니다 | 위 lock의 모듈 commit | API 이미지(`apps/api/Dockerfile`), 로컬 API 실행 |

## 받기

OCR 모델 저장소에 읽기 권한이 있는 계정으로 루트에서 실행합니다.

```sh
git submodule update --init packages/models/ocr-finetuned
```

### 점수 엔진

인프라 빌드 노드는 API, worker 이미지 빌드 전에 `score-engine.lock.json`에 맞춰 엔진을 빌드하고 테스트합니다. API 이미지에만 `score-engine/libdnfscore.so`를 넣습니다.

로컬에서는 `score-engine/`의 기존 라이브러리와 빌드 기록부터 확인합니다. Git이 추적하지 않는 파일도 테스트와 이미지 빌드에 쓰입니다.

1. 빌드한 commit, 버전, 번들을 lock의 `commit`, `version`, `bundle`과 대조합니다. 예전 submodule 기록만으로 불일치를 판단하지 않습니다.
2. 일치하면 그대로 씁니다. 다르거나 확인할 수 없으면 로컬 변경을 보존하고 해당 라이브러리만 별도 위치로 옮겨 보관합니다. Git 설정과 submodule 기록은 지우지 않습니다.
3. 필요한 라이브러리가 없으면 lock의 commit으로 빌드해 `score-engine/`에 둡니다.

라이브러리가 없으면 `@dfragon/server-core`의 실제 엔진 계산과 점수 worker 종료 테스트, API의 실제 엔진 상세 응답 테스트를 건너뜁니다.

### 스킬 계산 모듈

스킬 계산 모듈은 이 저장소에 없습니다. 인프라 빌드 노드는 API 이미지를 빌드할 때 `skill-rates.lock.json`의 commit으로 모듈을 빌드해 `skill-rates/`에 둡니다.
API 이미지 빌드와 `pnpm verify`에는 모듈 파일이 없어도 됩니다.
로컬에서 모듈이 필요하면 모듈 저장소의 그 commit에서 빌드한 `index.js`, `build-info.json`을 `skill-rates/`에 두고 API의 `SKILL_RATES_MODULE_DIR`로 지정합니다.

## 쓰기

소비 앱의 `devDependencies`에 `"@dfragon/models": "workspace:*"`를 두고 패키지 이름으로 파일 경로를 찾습니다.

```js
import { fileURLToPath } from 'node:url'

const modelPath = fileURLToPath(import.meta.resolve('@dfragon/models/ocr-finetuned/model.onnx'))
```

`exports`에 적은 파일만 가져올 수 있습니다. 새 모델 파일을 제공하려면 `package.json`의 `exports`에 경로를 추가합니다.

## 갱신

OCR 모델을 바꿀 때는 학습에 쓴 사전 순서와 출력 클래스 수(사전 문자 수 + 2)를 확인하고 submodule 변경을 PR에 넣습니다.

```sh
git -C packages/models/ocr-finetuned fetch origin
git -C packages/models/ocr-finetuned checkout <모델을-포함한-커밋-SHA>
git add packages/models/ocr-finetuned
```

점수 엔진을 갱신할 때는 `score-engine.lock.json`의 `commit`을 엔진 `main` 이력에서 고르고 `version`과 `bundle`을 그 commit의 `VERSION`, `BUNDLE`에 맞춥니다. 세 값은 API, worker 이미지 빌드 전에 검사합니다.
배포 전에 같은 캐릭터들의 점수를 이전 엔진과 비교합니다. 엔진의 `NOTICE`, `Cargo.lock`, Rust 버전이 바뀌면 같은 PR에서 [제3자 고지](../licenses/README.md#원본과-수집-범위)도 갱신합니다.
