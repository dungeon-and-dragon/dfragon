import type { TooltipPlace } from './useChartTooltipSlide'

export type ChartX = Readonly<{ key: string; title: string; tick: string | null }>

export type TooltipRow = Readonly<{
  key: string
  name: string
  color: string
  faded?: boolean
  value: string
  share?: string
}>

export type Hover = Readonly<{ key: string | null; open: boolean }>

export const NO_HOVER: Hover = { key: null, open: false }

// 처음에는 숨겨 두고, useChartTooltipSlide의 GSAP이 inline style의 visibility, opacity로 보이고 숨긴다.
export const TOOLTIP_CLASS =
  'pointer-events-none invisible absolute left-0 z-raised flex flex-col items-start rounded-control border border-line-strong bg-surface px-2 py-[5px] whitespace-nowrap opacity-0 shadow-popover'
export const TOOLTIP_TITLE_CLASS = 'text-xs text-fg-subtle'
export const TOOLTIP_COUNT_CLASS = 'num text-xs font-semibold'
// 앞뒤 값이 없는 칸 하나짜리 선은 길이가 0이라 선 끝이 butt이면 그려지지 않는다.
export const LINE_CLASS = 'fill-none stroke-[1.5] [stroke-linecap:square] [stroke-linejoin:miter]'
// 네모난 선 끝이 조각마다 1.5px을 더해, 화면에는 3px 조각과 3px 간격으로 보인다.
export const FADED_LINE_CLASS = '[stroke-dasharray:1.5_4.5]'
export const END_MARK_SIZE = 7
// 눈금 글자는 "12.5만"처럼 한글 단위가 섞여 숫자 글꼴을 쓰지 않는다. Monoplex KR의 한글은 전각이라 좁은 막대 아래 라벨이 겹친다.
export const AXIS_TEXT_CLASS = 'fill-fg-subtle text-2xs tabular-nums'

const AXIS_CHAR_WIDTH = 7
const AXIS_GAP = 10
const TOOLTIP_GAP = 12

export function axisWidth(labels: readonly string[]): number {
  const longest = Math.max(0, ...labels.map((label) => label.length))

  return Math.ceil(longest * AXIS_CHAR_WIDTH) + AXIS_GAP
}

export type TickAnchor = 'start' | 'middle' | 'end'

export type TickSpan = Readonly<{ index: number; left: number; right: number }>

const TICK_ANCHOR_SHIFT: Readonly<Record<TickAnchor, number>> = { start: 0, middle: 0.5, end: 1 }
const X_TICK_GAP = 6

export function tickSpanOf(index: number, label: string, x: number, anchor: TickAnchor): TickSpan {
  const width = label.length * AXIS_CHAR_WIDTH
  const left = x - width * TICK_ANCHOR_SHIFT[anchor]

  return { index, left, right: left + width }
}

// 가장 최근 칸인 오른쪽 끝 글자를 남기고 간격을 고르게 두려고, 오른쪽 끝부터 몇 칸마다 하나씩 남길지를 늘려 가며 겹치지 않는 첫 간격을 고른다.
export function fittingTicks(spans: readonly TickSpan[]): ReadonlySet<number> {
  const fromEnd = spans.toReversed()

  for (let stride = 1; stride <= fromEnd.length; stride += 1) {
    const kept = fromEnd.filter((_, order) => order % stride === 0)
    const fits = kept.every((span, order) => {
      const next = kept[order - 1]

      return next === undefined || span.right + X_TICK_GAP <= next.left
    })

    if (fits) {
      return new Set(kept.map(({ index }) => index))
    }
  }

  return new Set()
}

export function besideTooltipPlaceOf(
  anchor: HTMLElement,
  tooltip: HTMLElement,
  chart: HTMLElement
): TooltipPlace {
  const chartBox = chart.getBoundingClientRect()
  const anchorBox = anchor.getBoundingClientRect()
  const center = anchorBox.left + anchorBox.width / 2 - chartBox.left
  const right = center + TOOLTIP_GAP
  const fitsRight = right + tooltip.offsetWidth <= chartBox.width
  const x = fitsRight ? right : Math.max(0, center - TOOLTIP_GAP - tooltip.offsetWidth)

  return { x, y: 0 }
}
