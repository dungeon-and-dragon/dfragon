# 얼굴 색 비교 오프라인 평가

파티 HUD 얼굴 PNG와 Neople 캐릭터 이미지 후보를 오프라인으로 비교합니다.

## 실행

저장소 루트에서 실행합니다. 표본 폴더와 결과는 저장소 밖에 둡니다.

```bash
DFRAGON_PORTRAIT_SAMPLES=/path/to/samples \
DFRAGON_PORTRAIT_REPORT=/path/to/report.json \
pnpm --filter @dfragon/web run test:portrait-evaluation
```

`pnpm --filter @dfragon/web test`는 이 폴더에서 표본이 필요 없는 `*.test.ts`만 실행합니다.

| 환경 변수 | 설명 |
| --- | --- |
| `DFRAGON_PORTRAIT_SAMPLES` | `manifest.json`이 있는 표본 폴더. 이 변수를 생략하면 평가를 건너뜁니다. |
| `DFRAGON_PORTRAIT_REPORT` | 지정하면 후보별 점수까지 담은 결과를 이 경로에 JSON으로 저장합니다. |
| `DFRAGON_PORTRAIT_DETAIL` | `1`이면 후보별 distance, coverage, 비교한 셀 수 표를 추가로 출력합니다. |
| `DFRAGON_PORTRAIT_MIN_COVERAGE` | `minCoverage`. 기본 0.5 |
| `DFRAGON_PORTRAIT_MIN_COMPARED_CELLS` | `minComparedCells`. 기본 6 |
| `DFRAGON_PORTRAIT_TOP_FRACTION` | `topFraction`. 기본 0.5 |
| `DFRAGON_PORTRAIT_ANCHOR_RADIUS` | `anchorRadius`. 기본 2 |
| `DFRAGON_PORTRAIT_ANCHORS` | `0`이면 직업별 얼굴 위치를 쓰지 않고 모든 후보를 `topFraction` 범위에서 찾습니다. 기본값은 직업별 얼굴 위치 사용 |

기본 설정은 [`portrait.evaluation.ts`](portrait.evaluation.ts)의 `DEFAULT_POLICY`에 있습니다.

## manifest 형식

`manifest.json`의 경로는 manifest가 있는 폴더 기준 상대 경로이며 폴더 밖을 가리킬 수 없습니다.

```json
{
  "cases": [
    {
      "id": "case-01",
      "hud": "case-01/hud.png",
      "rasterScale": 1,
      "candidates": [
        { "id": "c0", "image": "case-01/candidate-0.png", "correct": true, "jobName": "귀검사(남)" },
        { "id": "c1", "image": "case-01/candidate-1.png" }
      ]
    }
  ]
}
```

- 케이스 id와 케이스 안의 후보 id는 중복될 수 없고, 정답(`correct: true`)은 케이스마다 정확히 1명입니다.
- `hud`는 이미 잘라 둔 HUD 얼굴 PNG이며 정사각이고 한 변이 `round(26 × rasterScale)`입니다.
- 후보 `image`에는 zoom=1 캐릭터 이미지 원본 PNG 경로를 적습니다. 이미지가 없으면 `null`입니다.
- id에는 `case-01`, `c0` 같은 익명 값을 씁니다.
- `jobName`은 후보의 기본 직업명이며 생략할 수 있습니다.

## 지표

`DFRAGON_PORTRAIT_REPORT`에 후보별 점수와 `gridSize`별 정확도, 점수 차이 요약을 저장합니다. 후보별 상세 표는 `DFRAGON_PORTRAIT_DETAIL=1`로 확인합니다.

## 후보 PNG 수집

후보는 Neople 캐릭터 이미지 `https://img-api.neople.co.kr/df/servers/{serverId}/characters/{characterId}?zoom=1`에서 받습니다. API key는 필요 없습니다. 요청이 몰리지 않게 한 번에 하나씩 받습니다. 이 도구는 네트워크를 쓰지 않으므로 받은 PNG는 표본 폴더에 직접 넣습니다. 동명 후보의 서버, 캐릭터 id 목록은 정답을 아는 상태에서 캐릭터 검색 결과로 확인합니다.

## 저장소에 넣지 않는 것

표본 PNG, `manifest.json`, 결과 JSON과 플레이어 식별자(캐릭터명, 서버, 캐릭터 id)는 저장소, CI, PR 본문에 넣지 않습니다. 결과를 공유할 때는 요약 수치만 적습니다.
