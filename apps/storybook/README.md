# Storybook

토큰, 공용 컴포넌트, 패턴, 화면을 실제 코드로 미리 보고, 화면 시안을 `Boards`에서 보는 Storybook입니다. 배포하지 않습니다.

## 실행과 검증

저장소 루트에서 실행합니다.

```sh
pnpm --filter @dfragon/storybook dev
pnpm --filter @dfragon/storybook test
pnpm --filter @dfragon/storybook lint
pnpm --filter @dfragon/storybook build
```

`dev` 서버는 `http://localhost:6006/`에 뜹니다. toolbar의 색 모드로 `html`의 `data-color-mode`를 라이트와 다크로 바꿉니다. `build`는 typecheck 뒤 정적 Storybook을 `dist`에 만듭니다. `pnpm verify`는 이 앱의 `test`, `build`를 실행합니다.

## 웹 UI 검색

저장소 루트에서 실행하면 설치된 Storybook의 `index` 명령으로 최신 story를 읽고 TypeScript 심벌로 웹 공개 API와 호출자를 연결합니다.
검색에는 서버나 기존 빌드가 필요하지 않습니다.
링크를 열 때는 위의 개발 서버를 실행합니다.

```sh
pnpm --filter @dfragon/storybook ui:find "스킬 비교"
pnpm --filter @dfragon/storybook ui:find "모험단 캐릭터 표"
pnpm --filter @dfragon/storybook ui:find "마법부여 부스탯"
pnpm --filter @dfragon/storybook ui:find --json
```

기본 출력은 검색어가 제목과 이름에 들어 있는 공개 웹 `Screens`를 최대 3개까지 먼저 보여 줍니다.
공용 UI는 용도, 심벌, import 경로에 포함된 단어로 찾습니다.
`Boards`의 시안은 검색과 변경 검토의 추천 화면에서 제외합니다.
공용 UI 결과에서 공개 import, 구현 파일, 실제 호출 예시와 사용 파일을 확인합니다.
웹 제품의 JSX와 함수 호출을 파일당 한 번 세며 테스트, fixture, handler, story를 제외합니다.

- `representative`는 용도별 대표 예시입니다. 선택한 탭에 따라 바뀌는 화면처럼 정적으로 찾기 어려운 경우도 포함합니다.
- `direct`는 해당 story 파일이 직접 참조한 UI입니다. `indirect`는 호출을 따라간 간접 후보이며 조건에 따라 실제 화면에 나타나지 않을 수 있습니다.
- 기본 출력은 종류별로 최대 3개 링크를 보여 줍니다. `--json`은 일치하는 공용 UI 전체와 story ID를 반환합니다.

대표 예시에는 `tags: ['ui-example-character-metrics']`처럼 용도별 별칭을 붙입니다.
[검색 도구](scripts/ui-catalog.mjs)에서 공개 심벌의 용도와 별칭을 연결합니다.
story 제목이나 export 이름을 바꿔도 같은 태그가 있으면 현재 링크를 찾습니다.

## 웹 UI 변경 검토

저장소 루트에서 실행합니다.
첫 두 명령은 기준 브랜치를 생략하면 `origin/main`을 씁니다.
작업 PR에서는 기준 브랜치 자리에 해당 PR의 최신 원격 base를 넣습니다.

```sh
pnpm --filter @dfragon/storybook ui:review origin/main
pnpm --filter @dfragon/storybook ui:coverage origin/main
pnpm --filter @dfragon/storybook ui:metrics
```

- `ui:review`는 웹과 보드에서 공통 조상 이후 추가하거나 고친 줄과 미추적 파일을 확인합니다.
  직접 지정한 색, 글자 크기, 간격과 도메인 UI 중복 후보에 위치를 표시하고 관련 API와 비교 화면을 추천합니다.
  표 열 폭, 차트 좌표, 기존 HTML 기록은 구분합니다.
  경고는 작업을 차단하지 않습니다.
  의미가 다른 수치, 크기와 맞물린 여백 등은 실제 사용처를 보고 판단합니다.
- `ui:coverage`는 Git 기준 커밋과 현재 카탈로그를 비교합니다.
  기준 소스를 임시로 읽을 때 Git과 tar를 사용합니다.
  `@dfragon/ui`에는 `Components`의 직접 예시가 필요하고 웹 UI에는 직접 예시나 대표 화면을 연결합니다.
  새 누락과 사라진 대표 연결은 실패로 보고하며 기존 누락은 차단하지 않습니다.
- Storybook 테스트는 보드와 보조 파일이 웹 슬라이스의 공개 경로를 사용하는지 검사합니다.
  API fixture와 MSW handler는 직접 가져올 수 있습니다.
  동적으로 계산한 경로는 별도로 확인합니다.

### 시안과 검색 지표

`ui:metrics`는 `Boards/`의 story ID를 한 건씩 세어 JSON으로 출력합니다.
기준 표본 50개의 ID와 일치하는 항목은 `previous`, 나머지는 `added`에 집계합니다.
ID를 바꾸면 신규 항목으로 분류됩니다.
`direct`는 React 직접 사용, `includingStatic`은 정적 변환까지 포함한 비율입니다.
코드에서 분류하기 어려운 항목은 `review`에서 확인합니다.

제품 UI를 재사용할 수 있는 보드에는 `ui-reusable`, 정적 형태만 탐색하는 보드에는 `ui-static` 태그를 붙입니다.
태그가 없거나 둘 다 있으면 `unspecified`에 세고 재사용 가능 표본에서는 제외합니다.
분모가 0이면 비율은 `null`입니다.
`search`에는 한국어 검색 결과에 기대 심벌이 포함된 건수와 전체 건수, 실패 목록이 나옵니다.

## 코드 위치

- `.storybook/`: Storybook 설정과 웹 화면과 같은 순서로 불러오는 전역 CSS를 둡니다.
- `src/foundations/`: `packages/design/theme.css`를 읽어 토큰을 그리는 `Foundations` 페이지를 둡니다.
- `public/mockServiceWorker.js`: story의 API 요청을 MSW handler로 받는 service worker입니다. `msw` 버전을 올리면 `pnpm --filter @dfragon/storybook exec msw init public --no-save`로 다시 만듭니다.
- 컴포넌트 story는 컴포넌트 옆(`packages/ui/src/*.stories.tsx`)에 둡니다.
- `src/boards/`: 시안 보드를 둡니다. 폴더 하나가 `Boards`의 묶음 하나이고, 폴더 이름은 주제와 Issue 번호(Issue가 없으면 날짜)입니다.
- `public/boards/`: 보드가 쓰는 그림을 둡니다.

## 웹 화면

`Screens`에서 현재 checkout의 웹 화면을 확인합니다.
새 화면은 [아카이브 예시](../web/src/pages/archive/archive.stories.tsx)처럼 [StoryRoute](../web/src/testing/story-support/StoryRoute.tsx)에 실제 웹 경로와 검색 조건을 전달합니다.
웹 라우터가 페이지와 메뉴, 푸터를 함께 그립니다.
화면별 응답은 `parameters.msw`에 지정합니다.
기본값은 비로그인과 오늘의 등급이며, 개별 story의 handler가 우선합니다.
공개 웹은 라이트 모드로 고정됩니다.

## 시안 보드

새 보드는 `Screens`에서 같은 데이터와 동작을 보여 주는 화면을 찾고, 그 화면의 React 컴포넌트와 fixture로 만듭니다.
기존 제품 UI가 없는 정적 형태 탐색과 과거 기록에만 HTML을 `?raw`로 읽는 `Board`를 씁니다.

1. 화면 story에서 사용하는 fixture, 라우터, provider를 확인합니다. 조회가 필요하면 같은 MSW handler를 `parameters.msw`에 연결합니다.
2. `src/boards/<묶음>/<묶음>.stories.tsx`에 `Boards/`로 시작하는 제목을 지정합니다. 제품 UI는 `@dfragon/ui`나 웹 슬라이스의 공개 경로에서 가져오고, 시안에서 달라지는 부분만 조합합니다.
3. `parameters`에 `boardParameters`를 지정하고 `globals`에 `boardViewport(1440)`, 모바일 story에는 `boardViewport(390)`을 지정합니다. 새 폭은 [board-viewport.ts](src/boards/board-viewport.ts)에 더합니다.
4. 그림은 `public/boards/`에 두고 `./boards/<파일>`로 씁니다. 웹의 직업 그림은 `./ranking-jobs/<파일>`로 씁니다.
5. 변경한 파일만 저장소의 Storybook formatter로 정리합니다. 두 폭과 라이트, 다크에서 데이터와 동작을 확인합니다. 확정한 보드는 story의 `name` 끝에 `확정`을 붙입니다.

### 경매 보주 예제

[제품 화면 story](../web/src/pages/lab-auction-orbs/auction-orbs.stories.tsx)는 `auctionHandlers`로 비교 결과를 보여 줍니다.
[모험단 표와 카드 가격 보드](src/boards/auction2697/AuctionPrice.stories.tsx)는 `TestRouter` 안에서 `#widgets/auction-orb-choice`의 `AuctionOrbChoice`에 보주와 선택 상태를 넘깁니다.
보드를 열고 다른 보주를 선택하면 선택 표시와 비교표가 함께 바뀝니다.

가격만 비교하려면 화면의 [fixture](../web/src/pages/lab-auction-orbs/api/auction-orbs.handlers.ts)에서 단가를 가져와 아래처럼 제품 컴포넌트에 넘깁니다.

```tsx
import { AuctionCardPrice } from '#entities/item'
import { storyOrbs } from '#pages/lab-auction-orbs/api/auction-orbs.handlers'

export const Price = {
  render: () => <AuctionCardPrice unitPrice={storyOrbs[0].unitPrice} />
}
```

첫 보주의 `19_300_000`은 `1,930만 골드`로 보입니다.
`unitPrice={null}`로 바꾸면 같은 자리에서 `—`를 확인할 수 있습니다.

### 보드 직접 열기

보드 하나만 열려면 `http://localhost:6006/iframe.html?id=<story id>&viewMode=story`를 엽니다. 다크 모드는 뒤에 `&globals=colorMode:dark`를 붙입니다. 이 주소에는 `boardViewport`의 폭이 적용되지 않으므로 창 폭을 보드 폭에 맞춥니다.
