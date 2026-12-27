export const SKILL_TOOLTIP = 'text-xs whitespace-nowrap'

export const SKILL_ICON = 'relative size-game-icon shrink-0 rounded-icon select-none'
export const EMPTY_SKILL_ICON = `${SKILL_ICON} box-border border border-line-strong bg-inset`

export const PIXELATED = '[image-rendering:pixelated]'

// 개화 마름모는 아이콘 아래 가운데에 걸치고, 강화 표식은 오른쪽 위에 둔다.
export const EVOLUTION_MARK = 'absolute -bottom-2 left-1/2 -ml-2 size-[17px]'
export const ENHANCEMENT_MARK = 'absolute -top-[7px] -right-[7px] size-[18px]'

// 갈래 칸 열은 섹션에서 가장 넓은 갈래 쌍에 맞추고 줄마다 그 폭을 두 칸으로 나눈다.
// 그래서 모든 갈래가 섹션에서 가장 긴 이름에 맞춘 같은 폭이 되고, 1번, 2번 갈래가 줄마다 같은 자리에 선다.
export const UPGRADE_ROWS =
  'm-0 grid list-none grid-cols-[auto_minmax(0,max-content)_1fr] gap-x-3 p-0'
export const UPGRADE_ROW =
  'col-span-full box-border grid min-h-[56px] grid-cols-subgrid items-center border-b border-line px-4 py-2'
export const UPGRADE_ROW_BODY = 'col-span-2 grid min-w-0 grid-cols-subgrid gap-y-2'
