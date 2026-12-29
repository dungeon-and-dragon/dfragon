# 닉네임 OCR 오프라인 평가

파티 프레임과 공대 상세 창의 닉네임 OCR을 게임 화면 PNG로 평가합니다. OCR 모델과 사전은 [공대 행 평가](../raid-row-evaluation/README.md)와 같은 형식을 씁니다.

## 실행

저장소 루트에서 실행합니다.
표본 폴더와 결과는 저장소 밖에 둡니다.

```bash
DFRAGON_NICKNAME_MANIFEST=/path/to/samples/manifest.json \
DFRAGON_NICKNAME_REPORT=/path/to/report.json \
DFRAGON_NICKNAME_CROPS=/path/to/crops \
pnpm --filter @dfragon/web run test:nickname-evaluation
```

`pnpm --filter @dfragon/web test`는 이 폴더에서 표본이 필요 없는 `*.test.ts`만 실행합니다.

| 환경 변수 | 설명 |
| --- | --- |
| `DFRAGON_NICKNAME_MANIFEST` | manifest 파일 경로. 이 변수를 생략하면 평가를 건너뜁니다. |
| `DFRAGON_NICKNAME_REPORT` | 지정하면 자리별 판독값과 요약을 이 경로에 JSON으로 저장합니다. |
| `DFRAGON_NICKNAME_CROPS` | 지정하면 검출한 자리별 crop을 이 폴더에 저장합니다. 아래 [crop 저장](#crop-저장)을 봅니다. |
| `DFRAGON_NICKNAME_OCR_MODEL` | OCR 모델 경로. 기본은 운영 모델 `packages/models/ocr-finetuned/model.onnx`입니다. |
| `DFRAGON_NICKNAME_OCR_DICTIONARY` | OCR 사전 경로. 기본은 `packages/models/ocr-finetuned/characters.txt`입니다. |

운영 모델은 `git submodule update --init packages/models/ocr-finetuned`로 받습니다.
새 모델은 ONNX로 내보내 `DFRAGON_NICKNAME_OCR_MODEL`로 같은 표본에 돌려 비교합니다. 웹에 넣을 모델은 `apps/web/ocr-model.config.mjs`에서 고르고, 웹의 `dev`, `build`가 `prepare-ocr-assets.mjs`로 모델의 입력, 출력 모양을 검사합니다.

## manifest 형식

이미지 경로는 manifest가 있는 폴더 기준 상대 경로이며 폴더 밖을 가리킬 수 없습니다.
이미지는 게임 client 영역 전체를 찍은 PNG만 받습니다.
게임이 저장한 JPEG는 PNG로 바꾼 사본을 `ingame-jpg`로 넣어 손실 압축 표본임을 표시합니다.

```json
{
  "cases": [
    {
      "id": "1920x1080_ui100_prtsc_01",
      "image": "originals/1920x1080_ui100_prtsc_01.png",
      "screen": "raid",
      "client": { "width": 1920, "height": 1080 },
      "uiPercent": 100,
      "capture": "prtsc",
      "slots": [
        { "slot": 1, "text": "가나다라" },
        { "slot": 12, "text": "Abc12", "uncertain": true }
      ]
    }
  ]
}
```

- `screen`은 `party`(파티 프레임)나 `raid`(공대 상세 창)입니다. 기본값이 없어 케이스마다 적어야 합니다.
- `client`는 게임 client 크기입니다. 화면 공유 프레임처럼 이미지 크기가 조금 달라도 집계는 이 값으로 묶습니다.
- `uiPercent`는 게임 설정의 UI 크기(0~100)이며 모르면 `null`입니다.
- `capture`는 `prtsc`(Alt+PrtSc), `share`(화면 공유 프레임), `snip`(Win+Shift+S), `ingame-jpg`(게임 내장 스크린샷의 PNG 사본) 중 하나입니다.
- `slots`의 `slot`은 `party`에서 화면의 자리 번호(1~4), `raid`에서 공대 창의 행 번호(1~12)입니다.
  `text`는 보이는 닉네임 그대로입니다.
  빈 배열이면 검출과 crop 저장만 합니다.
- `uncertain: true`인 정답은 채점에서 빼고 개수만 셉니다.
- 그 밖의 필드는 읽지 않습니다. 메모나 이전 판독값을 같은 파일에 둘 수 있습니다.

## 지표

`DFRAGON_NICKNAME_REPORT`에 자리별 판독 결과와 검출, 일치, 문자 오류율(CER) 요약을 저장합니다. `nickname`과 `raw` 결과를 같은 표본으로 비교합니다.

## crop 저장

`DFRAGON_NICKNAME_CROPS`를 주면 검출한 자리마다 이진화 전 원본 색 crop을 `{caseId}_slot{n}.png`로 저장합니다.
`raid`의 `n`은 행 번호입니다.
같은 폴더의 `index.json`에는 `{ "crops": [...] }` 형식으로 PNG 목록을 저장합니다.
각 항목에는 `caseId`, `screen`, `slot`, `file`, `scale`, `crop`, `client`, `image`, `uiPercent`, `capture`가 있습니다.
이 파일을 입력으로 쓰는 합성 데이터 보정 도구와 형식을 맞춥니다.

## 저장소에 넣지 않는 것

표본 PNG, manifest, crop, 결과 JSON과 캐릭터 닉네임은 저장소, CI, PR 본문에 넣지 않습니다.
결과를 공유할 때는 요약 수치만 적습니다.
