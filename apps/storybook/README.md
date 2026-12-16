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

[웹 UI 카탈로그](../../AGENTS.md#웹-ui-카탈로그)에서 모험단 캐릭터 표, 마법부여 부스탯 등으로 검색하면 공개 import 경로와 사용 예시, 제품 코드, 로컬 story를 함께 확인할 수 있습니다.

## 코드 위치

- `.storybook/`: Storybook 설정과 웹 화면과 같은 순서로 불러오는 전역 CSS를 둡니다.
- `src/foundations/`: `packages/design/theme.css`를 읽어 토큰을 그리는 `Foundations` 페이지를 둡니다.
- `public/mockServiceWorker.js`: story의 API 요청을 MSW handler로 받는 service worker입니다. `msw` 버전을 올리면 `pnpm --filter @dfragon/storybook exec msw init public --no-save`로 다시 만듭니다.
- 컴포넌트 story는 컴포넌트 옆(`packages/ui/src/*.stories.tsx`)에 둡니다.
- `src/boards/`: 시안 보드를 둡니다. 폴더 하나가 `Boards`의 묶음 하나이고, 폴더 이름은 주제와 Issue 번호(Issue가 없으면 날짜)입니다.
- `public/boards/`: 보드가 쓰는 그림을 둡니다.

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
