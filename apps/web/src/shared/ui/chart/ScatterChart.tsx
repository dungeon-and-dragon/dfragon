import type { ImageChipSprite } from '@dfragon/ui'
import { type CSSProperties, useId, useRef } from 'react'
import { LINE_REVEAL, useChartReveal } from './useChartReveal'
import { useChartTooltipSlide } from './useChartTooltipSlide'
import { niceScale, positionOf, type Scale } from './chart-geometry'
import { ChartTooltip } from './plot-parts'
import { AXIS_TEXT_CLASS, axisWidth, besideTooltipPlaceOf, type TooltipRow } from './plot-layout'
import { useChartHover } from './useChartHover'
import { useChartSize } from './useChartSize'

export type ScatterLine = Readonly<{ slope: number; intercept: number }>

export type ScatterPoint = Readonly<{
  key: string
  name: string
  x: number
  y: number
  image?: ImageChipSprite
}>

const DEFAULT_WIDTH = 640
const DEFAULT_HEIGHT = 320
const TOP = 24
const RIGHT = 8
const BOTTOM = 26
// 끝에 놓인 점이 축 밖으로 반쯤 나가지 않게 값 범위 양끝에 범위의 이만큼을 더 둔다.
const DOMAIN_PAD_SHARE = 0.04
const AXIS_NAME_BASELINE = 10
const TICK_LABEL_OFFSET = 4
const X_LABEL_BASELINE = 6
const X_TICK_SPACING = 80
const Y_TICK_SPACING = 52
const DOT_RADIUS = 5
const HOVER_DOT_RADIUS = 7
// 점이 작아 손가락으로도 누르기 쉽게 점보다 넓은 칸을 hover 영역으로 둔다.
const HIT_SIZE = 20
const IMAGE_SIZE = 26
const HOVER_IMAGE_SIZE = 34
const PORTRAIT_BORDER = 2

type ScatterChartProps = Readonly<{
  label: string
  points: readonly ScatterPoint[]
  color: string
  xName: string
  yName: string
  referenceLine?: ScatterLine
  formatXTick: (value: number) => string
  formatYTick: (value: number) => string
  tooltipRowsOf: (point: ScatterPoint) => TooltipRow[]
  height?: number
}>

function tickCountOf(length: number, spacing: number): number {
  return Math.max(2, Math.floor(length / spacing))
}

function scaleOf(values: readonly number[], length: number, spacing: number): Scale {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = (high - low) * DOMAIN_PAD_SHARE

  return niceScale(low - pad, high + pad, tickCountOf(length, spacing))
}

export function ScatterChart(props: ScatterChartProps): React.JSX.Element | null {
  if (props.points.length === 0) {
    return null
  }

  return <ScatterPlot {...props} />
}

function ScatterPlot({
  label,
  points,
  color,
  xName,
  yName,
  referenceLine,
  formatXTick,
  formatYTick,
  tooltipRowsOf,
  height = DEFAULT_HEIGHT
}: ScatterChartProps): React.JSX.Element {
  const { hover, show, areaProps } = useChartHover()
  const areaRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)
  const hitsRef = useRef(new Map<string, HTMLElement>())
  const size = useChartSize(areaRef, { width: DEFAULT_WIDTH, height })
  const clipId = useId()

  useChartReveal(areaRef, LINE_REVEAL)
  useChartTooltipSlide({
    chartRef: areaRef,
    tooltipRef,
    anchorsRef: hitsRef,
    shownKey: hover.key ?? undefined,
    open: hover.open,
    bars: points,
    placeOf: besideTooltipPlaceOf
  })

  const plotBottom = size.height - BOTTOM
  const yScale = scaleOf(
    points.map(({ y }) => y),
    plotBottom - TOP,
    Y_TICK_SPACING
  )
  const left = axisWidth(yScale.ticks.map(formatYTick))
  const right = size.width - RIGHT
  const xScale = scaleOf(
    points.map(({ x }) => x),
    right - left,
    X_TICK_SPACING
  )
  const shownPoint = hover.open ? points.find(({ key }) => key === hover.key) : undefined

  function xOf(value: number): number {
    return positionOf(value, xScale, left, right)
  }

  function yOf(value: number): number {
    return positionOf(value, yScale, plotBottom, TOP)
  }

  function registerHit(key: string, element: HTMLLIElement): () => void {
    hitsRef.current.set(key, element)

    return () => {
      hitsRef.current.delete(key)
    }
  }

  return (
    <div className="relative flex grow flex-col p-4">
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
          {yScale.ticks.map((tick, index) => (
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
                {formatYTick(tick)}
              </text>
            </g>
          ))}
          {xScale.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={xOf(tick)}
                x2={xOf(tick)}
                y1={TOP}
                y2={plotBottom}
                className="stroke-inset stroke-1"
              />
              <text
                x={xOf(tick)}
                y={size.height - X_LABEL_BASELINE}
                textAnchor="middle"
                className={AXIS_TEXT_CLASS}
              >
                {formatXTick(tick)}
              </text>
            </g>
          ))}
          <defs>
            <clipPath id={clipId}>
              <rect x={left} y={TOP} width={right - left} height={plotBottom - TOP} />
            </clipPath>
          </defs>
          <text x={left} y={AXIS_NAME_BASELINE} textAnchor="start" className={AXIS_TEXT_CLASS}>
            {yName}
          </text>
          <text
            x={right}
            y={plotBottom - TICK_LABEL_OFFSET}
            textAnchor="end"
            className={AXIS_TEXT_CLASS}
          >
            {xName}
          </text>
          {/* 드러내기 효과가 CSS clip-path를 쓰면 SVG clipPath 속성이 덮이므로 두 g로 나눈다. */}
          <g clipPath={`url(#${clipId})`}>
            <g data-chart-reveal="">
              {referenceLine !== undefined && (
                <line
                  x1={xOf(xScale.min)}
                  x2={xOf(xScale.max)}
                  y1={yOf(xScale.min * referenceLine.slope + referenceLine.intercept)}
                  y2={yOf(xScale.max * referenceLine.slope + referenceLine.intercept)}
                  strokeDasharray="4 4"
                  className="stroke-fg-subtle stroke-1"
                />
              )}
            </g>
          </g>
          <g data-chart-reveal="">
            {points
              .filter(({ image }) => image === undefined)
              .map(({ key, x, y }) => (
                <circle
                  key={key}
                  cx={xOf(x)}
                  cy={yOf(y)}
                  r={key === shownPoint?.key ? HOVER_DOT_RADIUS : DOT_RADIUS}
                  className="stroke-canvas stroke-1"
                  style={{ fill: color }}
                />
              ))}
          </g>
        </svg>
        <ul {...areaProps} className="absolute inset-0 m-0 list-none p-0">
          {points.map((point) => (
            <ScatterHit
              key={point.key}
              hitKey={point.key}
              name={point.name}
              x={xOf(point.x)}
              y={yOf(point.y)}
              image={point.image}
              color={color}
              hovered={point.key === shownPoint?.key}
              onHover={show}
              onLeave={areaProps.onMouseLeave}
              register={registerHit}
            />
          ))}
        </ul>
        <ChartTooltip
          tooltipRef={tooltipRef}
          title={shownPoint?.name}
          rows={shownPoint !== undefined ? tooltipRowsOf(shownPoint) : []}
        />
      </div>
    </div>
  )
}

// sprite 칸에서 세로 길이만큼의 가운데 정사각형을 잘라 원 안에 채운다.
function portraitStyle(
  { src, sheetWidth, x, y, width, height }: ImageChipSprite,
  size: number,
  color: string
): CSSProperties {
  const scale = size / height
  const left = -(x + (width - height) / 2) * scale
  const top = -y * scale
  const sheetSize = sheetWidth * scale

  return {
    width: size,
    height: size,
    backgroundImage: `url(${src})`,
    backgroundSize: `${sheetSize}px auto`,
    backgroundPosition: `${left}px ${top}px`,
    borderColor: color
  }
}

function hitSizeOf(image: ImageChipSprite | undefined, hovered: boolean): number {
  if (image === undefined) {
    return HIT_SIZE
  }

  if (hovered) {
    return HOVER_IMAGE_SIZE
  }

  return IMAGE_SIZE
}

function ScatterHit({
  hitKey,
  name,
  x,
  y,
  image,
  color,
  hovered,
  onHover,
  onLeave,
  register
}: {
  hitKey: string
  name: string
  x: number
  y: number
  image: ImageChipSprite | undefined
  color: string
  hovered: boolean
  onHover: (key: string) => void
  onLeave: () => void
  register: (key: string, element: HTMLLIElement) => () => void
}): React.JSX.Element {
  function showPoint(): void {
    onHover(hitKey)
  }

  function hitRef(element: HTMLLIElement): () => void {
    return register(hitKey, element)
  }

  const size = hitSizeOf(image, hovered)

  return (
    <li
      ref={hitRef}
      onMouseEnter={showPoint}
      className={`absolute${hovered ? ' z-raised' : ''}`}
      style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
    >
      {/* 겹쳐 마우스로 가려진 점도 키보드로 골라 값을 보게 한다. */}
      <button
        type="button"
        aria-label={name}
        onFocus={showPoint}
        onBlur={onLeave}
        className="block size-full cursor-default rounded-full focus-ring"
      >
        {image !== undefined && (
          <span
            aria-hidden="true"
            className="box-content block rounded-full border-2 bg-no-repeat"
            style={portraitStyle(image, size - PORTRAIT_BORDER * 2, color)}
          />
        )}
      </button>
    </li>
  )
}
