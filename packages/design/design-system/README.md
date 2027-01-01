# DFragon 디자인 시스템

DFragon 웹과 운영 화면이 쓰는 토큰, 글꼴, 컴포넌트 CSS입니다.
원본은 저장소의 `packages/design`이고, 이 시스템은 그 파일을 `pnpm --filter @dfragon/design build:design-system`으로 옮긴 결과입니다.
값은 `theme.css`에서만 고치고 이 페이지에서 고치지 않습니다.

## 원칙

- 화면은 가볍고 깔끔하며 믿음이 가게 그립니다. 장식보다 정렬, 간격, 글자 크기 차이로 위계를 만듭니다.
- 바탕, 글자, 선과 신호색은 무채색입니다. 색은 상황(성공, 경고, 오류), 게임 클라이언트의 색, 차트 계열에만 씁니다.
- 게임 색(레어리티, 강화, 세트 등)은 데이터의 뜻이라 바꾸지 않습니다. 밝은 바탕에서 명암비가 모자란 색만 라이트 값을 따로 둡니다.
- 라이트 모드가 기본이고 다크 모드도 같은 토큰으로 그립니다. 토큰마다 두 모드 값이 함께 있습니다.
- 표와 숫자가 많은 화면이라 밀도를 지킵니다. 숫자는 `tabular-nums`로 자릿수를 맞춥니다.

## 토큰 쓰는 법

- 색은 역할 이름(`color-canvas`, `color-fg-muted`)으로 씁니다. 원색 단계(`gray-*`)는 역할 토큰이 참조하는 값이라 화면에서 직접 쓰지 않습니다.
- 면은 `color-canvas` 위에 `color-surface`, `color-inset`, `color-control` 순서로 쌓습니다. 선은 `color-line`, 강한 구분선은 `color-line-strong`, 입력 칸 테두리는 `color-line-input`입니다. 글자는 `color-fg`, 보조는 `color-fg-muted`, 더 흐린 보조는 `color-fg-subtle`입니다.
- 주 버튼, 선택 표시, focus 테두리는 `color-signal`이고 그 위 글자는 `color-on-signal`입니다. 신호색은 한 화면에 적게 씁니다.
- 상태 칩의 면은 `color-*-weak`, 글자는 `color-fg-success`, `color-fg-warning`, `color-fg-danger`입니다.
- 차트는 `color-chart-1`부터 순서대로 쓰고, 기준 항목은 `color-chart-base`입니다. 차트에 게임 색이나 그라데이션을 쓰지 않습니다.
- 간격은 `spacing-0`부터 `spacing-16`까지 아홉 단계(0, 4, 8, 12, 16, 24, 32, 48, 64px)만 씁니다. 버튼과 입력 칸 높이는 `height-control-*`, 상단 바 높이는 `height-topbar`, 표 행 높이는 `height-row`, 표 헤더 높이는 `height-table-head`, 화면 상자 폭은 `container-page`입니다.
- 모서리는 배지, 상태 칩, 체크박스에 `rounded-badge`를, 아이템 아이콘에 `rounded-icon`을 씁니다. 공개 웹의 스킬 아이콘은 원본 모서리를 유지하고, 운영 화면의 스킬 아이콘에는 `rounded-icon`을 씁니다. 버튼, 입력 칸, 칩에는 `rounded-control`을, 카드, 팝오버, 리스트박스에는 `rounded-panel`을 씁니다. 캐릭터 초상화는 크기에 비례하는 `rounded-portrait`를 씁니다.
- 브라우저가 `corner-shape: squircle`을 지원하면 다섯 토큰 모두 스쿼클에 맞춰 반경이 커집니다. 다른 브라우저는 기본 반경으로 둥글게 그립니다. `rounded-full`, 상태 점, 스피너는 원형을 유지합니다.
- 글자는 `text-*` 단계로 쓰고 줄 높이는 단계에 들어 있습니다. 굵기는 `font-weight-*` 넷만 씁니다.
- CSS 전환은 `var(--duration-hover)`, `var(--duration-state)`와 `var(--ease-standard)`를 씁니다. 팝오버와 대화 상자의 이동 거리는 각각 `var(--motion-offset-popover)`, `var(--motion-offset-dialog)`입니다.
- Tailwind에서는 `transition-colors duration-hover ease-standard`, `transition-transform duration-state ease-standard`처럼 속성과 시간을 함께 지정합니다. 동작 줄이기를 켜면 두 전환 시간은 모두 0이 됩니다. 반복 회전에는 `motion-safe:animate-spin`을 씁니다.
- 접기 패널은 `collapsible-panel`, 화살표는 `motion-chevron-tree` 또는 `motion-chevron-flip`을 씁니다. 트리거의 직계 자식인 `MotionChevron`만 자동으로 회전합니다. `IconButton`처럼 아이콘을 다른 요소로 감싸면 `<MotionChevron variant="tree" open={expanded} />`처럼 열림 상태를 전달합니다.
- 드로어는 `drawer-panel`, `drawer-backdrop`을, 대화 상자는 `dialog-panel`, `dialog-backdrop`을 함께 씁니다.

## CSS로 쓰기

- 저장소 화면은 Tailwind CSS로 `theme.css`를 컴파일합니다. 토큰은 `bg-canvas`, `text-fg-muted`, `border-line` 같은 utility와 `var(--color-canvas)` 같은 CSS 변수로 씁니다.
- 컴포넌트 모양은 디자인 패키지의 컴포넌트 클래스(`btn`, `icon-btn`, `field`, `number-field`, `switch`, `checkbox`, `chip`, `image-chip`, `badge`, `select`, `listbox`, `tabs`, `tooltip`, `popover`, `confirm-popover`, `status-chip`, `status-spinner`, `page`, `topbar`, `divider-v`, `screen`, `section`, `section-cols`, `section-title`, `screen-head`, `screen-title`, `table`, `num`, `label`, `stat`, `portrait`, `link`, `skeleton`, `state`, `loading-line`, `pagination`)로 쓰고, 화면 배치는 utility나 inline style로 씁니다. 상태는 `disabled`, `aria-pressed`, `data-checked` 같은 속성으로 그립니다.
- 화면은 카드 상자 대신 선으로 구획을 나눕니다. 화면 상자(`screen`) 양옆 세로 선, 구획(`section`) 아래 창 전체 폭 가로 선과 두 선이 만나는 표식이 틀이고, 구획 안의 행과 줄은 좌우 16px에서 글자가 시작합니다. 600px 미만에서는 가로 선만 남습니다. 공개 웹(`data-theme="public-web"`)의 768px 이상 패널 내부는 좌우 12px(`--spacing-3`)에서 시작합니다.
- 표는 `table` 클래스 하나로 그립니다. 셀은 한 줄로 두고 넘치면 말줄임하며, 이름이 두 줄이 되는 표만 `table-wrap`을 붙입니다. 숫자 칸은 `table-num`, 가로 스크롤 상자는 `table-scroll`, 720px 최소 폭은 `table-wide`입니다.
- Tailwind CSS의 preflight는 쓰지 않습니다. 필요한 초기화는 `base.css`와 각 컴포넌트 클래스가 가집니다.
- 색 모드는 `html`의 `data-color-mode`(`light`, `dark`)가 `color-scheme`을 고정하고, 없으면 시스템 설정을 따릅니다. 이 시스템의 preview에서는 `html`의 `data-theme`도 같은 뜻입니다.

## 시안에서 쓰기

- [시안 보드 안내](../../../apps/storybook/README.md#시안-보드)에 따라 `apps/storybook/src/boards/`에 제품 React 컴포넌트와 fixture로 TSX 보드를 만들고 Storybook `Boards`에서 봅니다. HTML은 기존 제품 UI가 없는 정적 형태 탐색과 과거 기록에만 씁니다.
- 색과 컴포넌트 모양은 토큰 utility와 컴포넌트 클래스로 씁니다. 저장소 CSS로 그리므로 보드에 CSS를 따로 걸지 않습니다.
- 라이트, 다크는 Storybook toolbar의 색 모드로 바꿉니다.

## 글꼴

- 본문과 숫자는 `type.families`의 `sans`(IBM Plex Sans KR)를 씁니다. 굵기마다 파일이 하나씩 있습니다. 글꼴 파일은 `fonts/`에 있고 고지는 저장소의 `packages/licenses/notices/client`에 있습니다.

## 아이콘

- UI 아이콘은 Phosphor의 기본형(regular)과 채움형(fill)을 씁니다. 색은 글자색을 따릅니다.
- React에서는 `@dfragon/ui`에서 가져옵니다. 정적 HTML에서는 Phosphor 원본이나 공용 아이콘의 렌더링 결과를 씁니다. SVG 경로를 직접 만들거나 CSS, 문자, emoji로 아이콘을 그리지 않습니다.
