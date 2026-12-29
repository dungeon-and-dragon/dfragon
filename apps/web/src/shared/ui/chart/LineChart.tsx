import { useId, useRef } from 'react'
import { LINE_REVEAL } from '#shared/lib/animations/motion-tokens'
import { useChartReveal } from './useChartReveal'
import { useChartTooltipSlide } from './useChartTooltipSlide'
import { ChartLegend } from './ChartLegend'
import {
  type AxisMap,
  curvePath,
  definedRuns,
  lastDefined,
  niceScale,
  type Point,
  positionOf,
  valuedSpan
} from './chart-geometry'
import { ChartTooltip, HitList, SquareMark } from './plot-parts'
import {
  AXIS_TEXT_CLASS,
  END_MARK_SIZE,
  FADED_LINE_CLASS,
  LINE_CLASS,
  axisWidth,
  besideTooltipPlaceOf,
  type ChartX,
  fittingTicks,
  type TickAnchor,
  tickSpanOf
} from './plot-layout'
import { useChartHover } from './useChartHover'
import { useLegendToggle } from './useLegendToggle'
import { useChartSize } from './useChartSize'
import { useChartZoom } from './useChartZoom'

export type LineSeries = Readonly<{
  key: string
  name: string
  color: string
  faded?: boolean
  values: readonly (number | null)[]
}>

export type LineAxisTick = Readonly<{ at: number; label: string }>

export type LineTimeAxis = Readonly<{ min: number; max: number; ticks: readonly LineAxisTick[] }>

export type TimedChartX = ChartX & Readonly<{ at: number }>

type LineXAxis =
  | Readonly<{ x: readonly ChartX[]; timeAxis?: undefined }>
  | Readonly<{ x: readonly TimedChartX[]; timeAxis: LineTimeAxis }>

const DEFAULT_WIDTH = 640
const DEFAULT_HEIGHT = 250
const TOP = 8
const BOTTOM = 22
const RIGHT = 12
const TICK_LABEL_OFFSET = 4
const X_LABEL_BASELINE = 4
const Y_TICK_SPACING = 30
const HOVER_MARK_SIZE = 9
const POINT_MARK_SIZE = 5
const ZOOM_CLIP_PAD = 6

type LineChartProps = LineXAxis &
  Readonly<{
    label: string
    series: readonly LineSeries[]
    formatTick: (value: number) => string
    formatValue: (value: number) => string
    height?: number
    selectedKey?: string
    onSelect?: (key: string) => void
    fitValues?: boolean
  }>

export function LineChart(props: LineChartProps): React.JSX.Element | null {
  if (!hasLineValues(props.series) || props.x.length === 0) {
    return null
  }

  return <LinePlot {...props} />
}

function LinePlot(props: LineChartProps): React.JSX.Element {
  const {
    label,
    x: givenX,
    series,
    formatTick,
    formatValue,
    height = DEFAULT_HEIGHT,
    timeAxis,
    selectedKey,
    onSelect,
    fitValues = false
  } = props
  const times = timesOf(props)
  const { hover, show, areaProps } = useChartHover()
  const areaRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)
  const hitsRef = useRef(new Map<string, HTMLElement>())
  const size = useChartSize(areaRef, { width: DEFAULT_WIDTH, height })
  const valued = series.filter(({ values }) => values.some((value) => value != null))
  const toggle = useLegendToggle(valued.map(({ key }) => key))
  const shown = valued.filter(({ key }) => !toggle.hiddenKeys.has(key))
  // timeAxis는 부르는 쪽이 축 범위를 정하므로 좁히지 않는다.
  const narrowed = toggle.hiddenKeys.size > 0 && timeAxis === undefined
  const span = narrowed
    ? valuedSpan(givenX.map((_, index) => shown.some(({ values }) => values[index] != null)))
    : { start: 0, end: givenX.length }
  const x = givenX.slice(span.start, span.end)
  const drawn = shown.map((line) => {
    const values = line.values.slice(span.start, span.end)

    return { ...line, values }
  })
  const hoverIndex = hover.open ? x.findIndex(({ key }) => key === hover.key) : -1
  const selectedIndex = hoverIndex < 0 ? x.findIndex(({ key }) => key === selectedKey) : -1
  const crosshairIndex = hoverIndex >= 0 ? hoverIndex : selectedIndex
  useChartReveal(areaRef, LINE_REVEAL)
  useChartTooltipSlide({
    chartRef: areaRef,
    tooltipRef,
    anchorsRef: hitsRef,
    shownKey: hover.key ?? undefined,
    open: hover.open,
    bars: drawn,
    placeOf: besideTooltipPlaceOf
  })

  const values = drawn.flatMap(({ values }) => values.filter((value) => value != null))
  const plotBottom = size.height - BOTTOM
  const low = fitValues ? Math.min(...values) : 0
  const scale = niceScale(low, Math.max(low, ...values), tickCountOf(plotBottom - TOP))
  const left = axisWidth(scale.ticks.map(formatTick))
  const right = size.width - RIGHT
  const step = x.length > 1 ? (right - left) / (x.length - 1) : right - left
  const positions = times?.map(xAt)
  // 시간 간격이 짧아 점까지 겹치면 기록 순서로 간격을 맞추고 각 기록의 눈금을 쓴다.
  const useRecordOrder =
    onSelect !== undefined &&
    positions?.some((position, index) => {
      const previous = positions[index - 1]

      return previous !== undefined && position - previous < HOVER_MARK_SIZE
    })

  const timedXs = useRecordOrder ? undefined : positions

  function xOf(index: number): number {
    const timed = timedXs?.[index]

    if (timed !== undefined) {
      return timed
    }

    if (x.length > 1) {
      return left + index * step
    }

    return (left + right) / 2
  }

  function xAt(at: number): number {
    if (timeAxis === undefined || timeAxis.max === timeAxis.min) {
      return (left + right) / 2
    }

    return left + ((at - timeAxis.min) / (timeAxis.max - timeAxis.min)) * (right - left)
  }

  function yOf(value: number): number {
    return positionOf(value, scale, plotBottom, TOP)
  }

  function xMap(): AxisMap {
    if (timeAxis !== undefined && !useRecordOrder) {
      const timeSpan = timeAxis.max - timeAxis.min
      const slope = timeSpan === 0 ? 0 : (right - left) / timeSpan
      const offset = left - timeAxis.min * slope

      return { slope, offset }
    }

    const slope = x.length > 1 ? step : 0
    const offset = left - span.start * slope

    return { slope, offset }
  }

  function yMap(): AxisMap {
    const slope = (TOP - plotBottom) / (scale.max - scale.min)
    const offset = plotBottom - scale.min * slope

    return { slope, offset }
  }

  const clipId = useId()
  const toggled = [...toggle.hiddenKeys].toSorted().join('\n')
  const xAxisMap = xMap()
  const yAxisMap = yMap()
  useChartZoom(areaRef, toggled, { x: xAxisMap, y: yAxisMap })

  function pointOf({ index, value }: Point): Readonly<{ x: number; y: number }> {
    const pointX = xOf(index)
    const pointY = yOf(value)

    return { x: pointX, y: pointY }
  }

  function registerHit(key: string, element: HTMLLIElement): () => void {
    hitsRef.current.set(key, element)

    return () => {
      hitsRef.current.delete(key)
    }
  }

  function rowsAt(index: number) {
    return drawn.flatMap(({ key, name, color, faded, values }) => {
      const value = values[index]

      if (value == null) {
        return []
      }

      const formatted = formatValue(value)

      return [{ key, name, color, faded, value: formatted }]
    })
  }

  const shownTicks = fittingTicks(
    x.flatMap(({ tick }, index) => {
      if (tick == null) {
        return []
      }

      return [tickSpanOf(index, tick, xOf(index), anchorOf(index, x.length))]
    })
  )

  const edgePadding = onSelect === undefined ? 0 : RIGHT
  const places = x.map((_, index) => {
    const center = xOf(index)
    const start = index > 0 ? (xOf(index - 1) + center) / 2 : left - edgePadding
    const end = index < x.length - 1 ? (center + xOf(index + 1)) / 2 : right + edgePadding

    return { left: start, width: end - start }
  })

  return (
    <div className="relative flex grow flex-col p-4">
      <ChartLegend
        items={valued.map(({ key, name, color, faded }) => ({
          key,
          name,
          color,
          faded,
          mark: 'line'
        }))}
        toggle={toggle}
      />
      <div
        ref={areaRef}
        role="group"
        aria-label={label}
        className="relative grow"
        style={{ minHeight: height }}
      >
        <svg
          aria-hidden="true"
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="absolute inset-0 block overflow-visible"
        >
          {scale.ticks.map((tick, index) => (
            <g key={tick}>
              <line
                x1={left}
                x2={right}
                y1={yOf(tick)}
                y2={yOf(tick)}
                className={index === 0 ? 'stroke-line-strong stroke-1' : 'stroke-inset stroke-1'}
              />
              <text
                x={left - TICK_LABEL_OFFSET * 2}
                y={yOf(tick) + TICK_LABEL_OFFSET}
                textAnchor="end"
                className={AXIS_TEXT_CLASS}
              >
                {formatTick(tick)}
              </text>
            </g>
          ))}
          {!useRecordOrder &&
            timeAxis?.ticks.map(({ at, label }) => (
              <text
                key={at}
                x={xAt(at)}
                y={size.height - X_LABEL_BASELINE}
                textAnchor="middle"
                className={AXIS_TEXT_CLASS}
              >
                {label}
              </text>
            ))}
          {crosshairIndex >= 0 && (
            <line
              x1={xOf(crosshairIndex)}
              x2={xOf(crosshairIndex)}
              y1={TOP}
              y2={plotBottom}
              className="stroke-line-strong stroke-1"
            />
          )}
          <defs>
            <clipPath id={clipId}>
              <rect
                x={left - ZOOM_CLIP_PAD}
                y={0}
                width={right - left + ZOOM_CLIP_PAD * 2}
                height={size.height}
              />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            {timedXs === undefined &&
              x.map(
                ({ key, tick }, index) =>
                  tick != null &&
                  shownTicks.has(index) && (
                    <text
                      key={key}
                      data-chart-zoom-x={xOf(index)}
                      x={xOf(index)}
                      y={size.height - X_LABEL_BASELINE}
                      textAnchor={anchorOf(index, x.length)}
                      className={AXIS_TEXT_CLASS}
                    >
                      {tick}
                    </text>
                  )
              )}
            <g data-chart-reveal="">
              <g data-chart-zoom="">
                {drawn.flatMap(({ key, color, faded, values }) =>
                  definedRuns(values).map((run) => (
                    <path
                      key={`${key}-${run[0]?.index}`}
                      d={curvePath(run.map(pointOf))}
                      vectorEffect="non-scaling-stroke"
                      className={`${LINE_CLASS} ${faded ? FADED_LINE_CLASS : ''}`}
                      style={{ stroke: color }}
                    />
                  ))
                )}
              </g>
            </g>
            {drawn.map(({ key, color, values }) => {
              if (onSelect !== undefined) {
                return values.map((value, index) =>
                  value !== null ? (
                    <SquareMark
                      key={`${key}-${x[index]?.key}`}
                      x={xOf(index)}
                      y={yOf(value)}
                      size={POINT_MARK_SIZE}
                      style={{ fill: color }}
                    />
                  ) : null
                )
              }

              const end = lastDefined(values)

              if (end == null) {
                return null
              }

              return (
                <SquareMark
                  key={key}
                  data-chart-end=""
                  data-chart-zoom-x={xOf(end.index)}
                  data-chart-zoom-y={yOf(end.value)}
                  x={xOf(end.index)}
                  y={yOf(end.value)}
                  size={END_MARK_SIZE}
                  style={{ fill: color }}
                />
              )
            })}
          </g>
          {crosshairIndex >= 0 &&
            drawn.map(({ key, color, values }) => {
              const value = values[crosshairIndex]

              if (value == null) {
                return null
              }

              return (
                <SquareMark
                  key={key}
                  x={xOf(crosshairIndex)}
                  y={yOf(value)}
                  size={hoverIndex >= 0 ? HOVER_MARK_SIZE : END_MARK_SIZE}
                  style={{ fill: color }}
                />
              )
            })}
        </svg>
        <HitList
          x={x}
          places={places}
          onSelect={onSelect}
          selectedKey={selectedKey}
          onHover={show}
          areaProps={areaProps}
          register={registerHit}
        />
        <ChartTooltip
          tooltipRef={tooltipRef}
          title={hoverIndex >= 0 ? x[hoverIndex]?.title : undefined}
          rows={hoverIndex >= 0 ? rowsAt(hoverIndex) : []}
        />
      </div>
    </div>
  )
}

function timesOf(axis: LineXAxis): readonly number[] | null {
  if (axis.timeAxis === undefined) {
    return null
  }

  return axis.x.map(({ at }) => at)
}

function hasLineValues(series: readonly LineSeries[]): boolean {
  return series.some(({ values }) => values.some((value) => value != null))
}

function tickCountOf(plotHeight: number): number {
  return Math.max(2, Math.floor(plotHeight / Y_TICK_SPACING))
}

function anchorOf(index: number, count: number): TickAnchor {
  if (count > 1 && index === 0) {
    return 'start'
  }

  if (count > 1 && index === count - 1) {
    return 'end'
  }

  return 'middle'
}
