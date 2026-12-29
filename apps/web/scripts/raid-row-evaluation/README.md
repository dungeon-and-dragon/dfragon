# 공대 행 판독 오프라인 평가

공대 상세 창 PNG에서 창 검출, 수치 열과 직업명 OCR을 평가합니다.

## 실행

저장소 루트에서 실행합니다. 표본 폴더와 결과는 저장소 밖에 둡니다.

```bash
DFRAGON_RAID_ROW_SAMPLES=/path/to/samples \
DFRAGON_RAID_ROW_REPORT=/path/to/report.json \
pnpm --filter @dfragon/web run test:raid-row-evaluation
```

`pnpm --filter @dfragon/web test`는 이 폴더에서 표본이 필요 없는 `*.test.ts`만 실행합니다.

| 환경 변수 | 설명 |
| --- | --- |
| `DFRAGON_RAID_ROW_SAMPLES` | `manifest.json`이 있는 표본 폴더. 이 변수를 생략하면 평가를 건너뜁니다. |
| `DFRAGON_RAID_ROW_REPORT` | 지정하면 행별 판독값과 요약을 이 경로에 JSON으로 저장합니다. |
| `DFRAGON_RAID_ROW_OCR_MODEL` | OCR 모델 경로. 기본은 `packages/models/ocr-finetuned/model.onnx`입니다. |
| `DFRAGON_RAID_ROW_OCR_DICTIONARY` | OCR 사전 경로. 기본은 `packages/models/ocr-finetuned/characters.txt`입니다. |

모델이나 사전 파일이 없으면 직업명 OCR만 `not_run`으로 남기고 나머지를 측정합니다. 파인튜닝 모델은 `git submodule update --init --recursive packages/models/ocr-finetuned`로 받습니다.

## manifest 형식

`manifest.json`의 경로는 manifest가 있는 폴더 기준 상대 경로이며 폴더 밖을 가리킬 수 없습니다. 이미지는 게임 client 영역 전체를 찍은 PNG 원본입니다.

```json
{
  "cases": [
    {
      "id": "raid-01",
      "image": "originals/raid-01.png",
      "columnKind": "equipment-score",
      "rows": [
        {
          "row": 1,
          "jobGrowName": "眞 소드마스터",
          "visibleJobText": "眞 소드마스",
          "jobClipped": true,
          "valueText": "2,212",
          "uniqueName": null,
          "candidates": []
        }
      ]
    }
  ]
}
```

- `columnKind`는 화면의 수치 열 종류(`fame`, `equipment-score`, `unknown`)입니다.
- `jobGrowName`은 잘리지 않은 전체 직업명, `visibleJobText`는 화면에 보이는 글자까지입니다. 긴 직업명은 돋보기 아이콘 앞에서 글자 중간이 잘립니다.
- `valueText`는 화면 표기 그대로 적습니다(`12,345`, `1000.4K`).
- `uniqueName`은 같은 이름의 후보가 1명뿐이면 `true`, 동명 후보가 있으면 `false`, 확인하지 않았으면 `null`입니다.
- `candidates`는 선택 항목입니다. 정답을 아는 상태에서 동명 후보의 `fame`, `jobName`, `jobGrowName`를 따로 모아 적고, 정답 후보 1명에 `correct: true`를 둡니다. 모든 행에 후보가 없으면 명성 차이는 `not_run`입니다.
- 그 밖의 필드는 읽지 않습니다. 정답 확인에 쓰는 캐릭터 이름 같은 메모를 같은 파일에 둘 수 있습니다.

## 지표

`DFRAGON_RAID_ROW_REPORT`에 행별 판독 결과와 창 검출, 열 종류, 수치 표기, 직업명 OCR, 동명 후보 비교 요약을 저장합니다.

## 기준 이미지

`src/features/capture-search/lib/capture/raid/`의 다음 파일을 읽습니다. 캐릭터 이름이나 참가자 정보가 든 영역은 넣지 않았습니다.

- `raid-heading.png`는 창 검출 기준 헤더입니다.
- `raid-value-heading-fame.png`와 `raid-value-heading-equipment-score.png`는 수치 열 제목 이미지입니다.
- `raid-value-glyphs.png`는 [dnf-ocr-synth](https://github.com/dungeon-and-dragon/dnf-ocr-synth)로 만든 숫자, 쉼표, 소수점, `K`의 sprite입니다. 글자별 폭은 `raid-value-glyphs.ts`에 있습니다.

## 저장소에 넣지 않는 것

표본 PNG, `manifest.json`, 결과 JSON과 플레이어 식별자(캐릭터명, 서버, 캐릭터 id)는 저장소, CI, PR 본문에 넣지 않습니다. 결과를 공유할 때는 요약 수치만 적습니다.
