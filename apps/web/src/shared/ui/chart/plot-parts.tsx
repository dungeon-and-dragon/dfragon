import { type ChartX, TOOLTIP_CLASS, TOOLTIP_TITLE_CLASS, type TooltipRow } from './plot-layout'
import type { ChartHoverAreaProps } from './useChartHover'

export function SquareMark({
  x,
  y,
  size,
  ...rectProps
}: { x: number; y: number; size: number } & Omit<
  React.ComponentProps<'rect'>,
  'x' | 'y' | 'width' | 'height'
>): React.JSX.Element {
  return <rect x={x - size / 2} y={y - size / 2} width={size} height={size} {...rectProps} />
}

export function ChartTooltip({
  tooltipRef,
  title,
  titleValue,
  rows
}: {
  tooltipRef: React.RefObject<HTMLSpanElement | null>
  title: string | undefined
  titleValue?: string
  rows: readonly TooltipRow[]
}): React.JSX.Element {
  return (
    <span ref={tooltipRef} aria-hidden="true" className={`${TOOLTIP_CLASS} top-0`}>
      {title != null && (
        <span className={TOOLTIP_TITLE_CLASS}>
          {title}
          {titleValue != null && <span className="tooltip-card-head-value">{titleValue}</span>}
        </span>
      )}
      <span className="tooltip-card-section flex flex-col">
        {rows.map(({ key, name, color, faded, value, share }) => (
          <span
            key={key}
            className="tooltip-card-row items-center justify-start gap-2 tabular-nums"
          >
            <i
              className={`h-2 w-2 shrink-0 ${faded ? 'opacity-50' : ''}`}
              style={{ backgroundColor: color }}
            />
            <span className="text-fg-muted">{name}</span>
            <span className="ml-auto pl-3 num font-semibold">{value}</span>
            {share != null && (
              <span className="w-[44px] text-right num text-fg-muted">{share}</span>
            )}
          </span>
        ))}
      </span>
    </span>
  )
}

export function HitList({
  x,
  places,
  onSelect,
  selectedKey,
  onHover,
  areaProps,
  register
}: {
  x: readonly ChartX[]
  places: readonly Readonly<{ left: number; width: number }>[]
  onHover: (key: string) => void
  onSelect?: (key: string) => void
  selectedKey?: string
  areaProps: ChartHoverAreaProps
  register: (key: string, element: HTMLLIElement) => () => void
}): React.JSX.Element {
  return (
    <ul {...areaProps} className="absolute inset-0 m-0 list-none p-0">
      {x.map(({ key, title }, index) => (
        <HitArea
          key={key}
          hitKey={key}
          title={title}
          onSelect={onSelect}
          selected={selectedKey === key}
          place={places[index] ?? { left: 0, width: 0 }}
          onHover={onHover}
          register={register}
        />
      ))}
    </ul>
  )
}

function HitArea({
  hitKey,
  title,
  onSelect,
  selected,
  place: { left, width },
  onHover,
  register
}: {
  hitKey: string
  title: string
  onSelect?: (key: string) => void
  selected: boolean
  place: Readonly<{ left: number; width: number }>
  onHover: (key: string) => void
  register: (key: string, element: HTMLLIElement) => () => void
}): React.JSX.Element {
  function handleMouseEnter(): void {
    onHover(hitKey)
  }

  function handleClick(): void {
    onSelect?.(hitKey)
  }

  function hitRef(element: HTMLLIElement): () => void {
    return register(hitKey, element)
  }

  return (
    <li
      ref={hitRef}
      onMouseEnter={handleMouseEnter}
      className="absolute top-0 bottom-0"
      style={{ left, width }}
    >
      {onSelect !== undefined && (
        <button
          type="button"
          className="block h-full w-full cursor-pointer p-0 focus-ring-inset"
          aria-label={title}
          aria-pressed={selected}
          onClick={handleClick}
        />
      )}
    </li>
  )
}
