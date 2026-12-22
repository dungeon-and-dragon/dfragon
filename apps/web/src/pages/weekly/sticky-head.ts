import type { CSSProperties } from 'react'

export const STICKY_HEAD = 'bg-canvas md:sticky md:top-(--sticky-head-top,0px) md:z-raised'

// border-collapse 표에서는 sticky 헤더의 border가 따라 움직이지 않아 아래 선을 shadow로 그린다.
export const STICKY_HEAD_CELL = 'md:border-b-0 md:shadow-[inset_0_-1px_0_var(--color-line)]'

// 가로로 넘치는 폭에서만 스크롤 틀을 두어 넓은 화면의 표 헤더는 창 기준으로 붙는다.
export const WIDE_STICKY_TABLE_FRAME = 'weekly-clear-scroll max-md:relative max-md:overflow-x-auto'

export const WIDE_STICKY_HEAD =
  'bg-canvas md:sticky md:top-(--adventure-tabs-height,0px) md:z-raised'

export const WIDE_STICKY_HEAD_CELL = 'md:border-b-0 md:shadow-[inset_0_-1px_0_var(--color-line)]'

export function adventureTabsHeight(height: number): CSSProperties {
  const top = `calc(var(--site-sticky-top, 0px) + ${height}px)`

  return { '--adventure-tabs-height': top } as CSSProperties
}
