import { IconButton, type ImageChipSprite, MinusIcon, PlusIcon } from '@dfragon/ui'
import { type CSSProperties, type PointerEvent, useId, useRef, useState } from 'react'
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
// + 한 번에 보이는 범위를 이만큼 줄이고, 전체의 1/MAX_ZOOM보다 좁게는 확대하지 않는다.
const ZOOM_STEP = 2
const MAX_ZOOM = 8
// 확대 버튼은 플롯 오른쪽 아래에서 x축 이름 위에 둔다.
const ZOOM_CONTROL_BOTTOM = BOTTOM + 24
// 손가락이 이만큼 움직이기 전까지는 탭으로 보고 범위를 옮기지 않는다.
// 브라우저가 탭으로 보는 거리보다 넓게 잡아, 끈 뒤에 click이 와서 툴팁이 열리지 않게 한다.
const TOUCH_PAN_SLOP = 16

type ValueRange = Readonly<{ low: number; high: number }>
type ZoomView = Readonly<{ x: ValueRange; y: ValueRange }>
type Pan = Readonly<{
  pointerId: number
  clientX: number
  clientY: number
  view: ZoomView
  started: boolean
}>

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

function fullRangeOf(values: readonly number[], count: number): ValueRange {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = (high - low) * DOMAIN_PAD_SHARE
  const { min, max } = niceScale(low - pad, high + pad, count)

  return { low: min, high: max }
}

// 확대한 범위는 끌어 옮길 때 축이 튀지 않게 범위를 그대로 쓰고 눈금만 범위 안에서 고른다.
function scaleOf(range: ValueRange, count: number): Scale {
  const { ticks } = niceScale(range.low, range.high, count)
  const inside = ticks.filter((tick) => tick >= range.low && tick <= range.high)

  return { min: range.low, max: range.high, ticks: inside }
}

function widthOf({ low, high }: ValueRange): number {
  return high - low
}

function clampRange(range: ValueRange, full: ValueRange): ValueRange {
  const width = Math.min(widthOf(range), widthOf(full))
  const low = Math.min(Math.max(range.low, full.low), full.high - width)
  const high = low + width

  return { low, high }
}

function scaledRange(range: ValueRange, full: ValueRange, factor: number): ValueRange {
  const center = (range.low + range.high) / 2
  const half = Math.max(widthOf(range) * factor, widthOf(full) / MAX_ZOOM) / 2

  return clampRange({ low: center - half, high: center + half }, full)
}

function isInside(value: number, { min, max }: Scale): boolean {
  return value >= min && value <= max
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
  const [zoom, setZoom] = useState<ZoomView | null>(null)
  const panRef = useRef<Pan | null>(null)

  useChartReveal(areaRef, LINE_REVEAL)

  const plotBottom = size.height - BOTTOM
  const yCount = tickCountOf(plotBottom - TOP, Y_TICK_SPACING)
  const fullY = fullRangeOf(
    points.map(({ y }) => y),
    yCount
  )

  const yScale = scaleOf(zoom?.y ?? fullY, yCount)
  const left = axisWidth(yScale.ticks.map(formatYTick))
  const right = size.width - RIGHT
  const xCount = tickCountOf(right - left, X_TICK_SPACING)
  const fullX = fullRangeOf(
    points.map(({ x }) => x),
    xCount
  )

  const xScale = scaleOf(zoom?.x ?? fullX, xCount)
  const full: ZoomView = { x: fullX, y: fullY }
  const view = zoom ?? full
  const canZoomIn = widthOf(view.x) * MAX_ZOOM > widthOf(fullX)
  const visible = points.filter(({ x, y }) => isInside(x, xScale) && isInside(y, yScale))
  const shownPoint = hover.open ? visible.find(({ key }) => key === hover.key) : undefined
  const panClass =
    zoom !== null
      ? ' touch-pinch-zoom [@media(pointer:fine)]:cursor-grab active:cursor-grabbing'
      : ''

  useChartTooltipSlide({
    chartRef: areaRef,
    tooltipRef,
    anchorsRef: hitsRef,
    shownKey: hover.key ?? undefined,
    open: hover.open,
    bars: visible,
    placeOf: besideTooltipPlaceOf
  })

  function xOf(value: number): number {
    return positionOf(value, xScale, left, right)
  }

  function yOf(value: number): number {
    return positionOf(value, yScale, plotBottom, TOP)
  }

  function zoomBy(factor: number): void {
    const x = scaledRange(view.x, fullX, factor)
    const y = scaledRange(view.y, fullY, factor)

    if (widthOf(x) >= widthOf(fullX) && widthOf(y) >= widthOf(fullY)) {
      setZoom(null)

      return
    }

    setZoom({ x, y })
  }

  function zoomIn(): void {
    zoomBy(1 / ZOOM_STEP)
  }

  function zoomOut(): void {
    zoomBy(ZOOM_STEP)
  }

  // 확대한 동안 플롯 안을 마우스로 끌거나(점 밖의 빈 곳) 한 손가락으로 끌면 보이는 범위를 옮긴다.
  // 확대하지 않았을 때와 축 글자 줄의 터치, 핀치 줌은 브라우저에 맡겨 차트 위에서도 페이지를 스크롤할 수 있게 한다.
  function startPan(event: PointerEvent<HTMLUListElement>): void {
    areaProps.onPointerDown(event)

    if (zoom === null || !canStartPan(event)) {
      return
    }

    const { pointerId, clientX, clientY } = event
    const touch = event.pointerType === 'touch'

    if (!touch) {
      event.currentTarget.setPointerCapture(pointerId)
    }

    panRef.current = { pointerId, clientX, clientY, view: zoom, started: !touch }
  }

  function movePan(event: PointerEvent<HTMLUListElement>): void {
    const pressed = panRef.current

    if (pressed === null || pressed.pointerId !== event.pointerId) {
      return
    }

    const pan = startedPanOf(pressed, event)

    if (pan === null) {
      return
    }

    if (!pressed.started) {
      // 터치는 처음 누른 점이 capture를 잡는데, 그 점이 범위 밖으로 나가 사라져도 끝까지 옮기게 차트로 옮긴다.
      event.currentTarget.setPointerCapture(event.pointerId)
      panRef.current = pan
    }

    const dx = ((event.clientX - pan.clientX) / (right - left)) * widthOf(pan.view.x)
    const dy = ((event.clientY - pan.clientY) / (plotBottom - TOP)) * widthOf(pan.view.y)
    const x = clampRange({ low: pan.view.x.low - dx, high: pan.view.x.high - dx }, fullX)
    const y = clampRange({ low: pan.view.y.low + dy, high: pan.view.y.high + dy }, fullY)
    setZoom({ x, y })
  }

  function endPan(event: PointerEvent<HTMLUListElement>): void {
    if (panRef.current?.pointerId === event.pointerId) {
      panRef.current = null
    }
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
            {visible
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
        <ul
          {...areaProps}
          onPointerDown={startPan}
          onPointerMove={movePan}
          onPointerUp={endPan}
          onPointerCancel={endPan}
          className={`absolute m-0 list-none p-0 select-none${panClass}`}
          style={{ left, top: TOP, right: RIGHT, bottom: BOTTOM }}
        >
          {visible.map((point) => (
            <ScatterHit
              key={point.key}
              hitKey={point.key}
              name={point.name}
              x={xOf(point.x) - left}
              y={yOf(point.y) - TOP}
              image={point.image}
              color={color}
              hovered={point.key === shownPoint?.key}
              onHover={show}
              onLeave={areaProps.onMouseLeave}
              register={registerHit}
            />
          ))}
        </ul>
        <div
          className="absolute z-raised flex gap-1 rounded-control border border-line-strong bg-canvas p-1 shadow-popover"
          style={{ right: RIGHT, bottom: ZOOM_CONTROL_BOTTOM }}
        >
          <IconButton
            size="sm"
            aria-label="축소"
            icon={<MinusIcon className="size-icon-sm" />}
            disabled={zoom === null}
            onClick={zoomOut}
          />
          <IconButton
            size="sm"
            aria-label="확대"
            icon={<PlusIcon className="size-icon-sm" />}
            disabled={!canZoomIn}
            onClick={zoomIn}
          />
        </div>
        <ChartTooltip
          tooltipRef={tooltipRef}
          title={shownPoint?.name}
          rows={shownPoint !== undefined ? tooltipRowsOf(shownPoint) : []}
        />
      </div>
    </div>
  )
}

// 탭과 구분하느라 기다린 거리만큼 그림이 튀지 않게, 시작점을 그 거리만큼 손가락 쪽으로 당긴다.
function startedPanOf(pan: Pan, { clientX, clientY }: PointerEvent): Pan | null {
  if (pan.started) {
    return pan
  }

  const dx = clientX - pan.clientX
  const dy = clientY - pan.clientY
  const distance = Math.hypot(dx, dy)

  if (distance < TOUCH_PAN_SLOP) {
    return null
  }

  const share = TOUCH_PAN_SLOP / distance
  const startX = pan.clientX + dx * share
  const startY = pan.clientY + dy * share

  return { ...pan, clientX: startX, clientY: startY, started: true }
}

// 터치는 점 위에서 시작해도 끌 수 있고, 마우스는 점을 누르는 동작과 겹치지 않게 빈 곳의 왼쪽 버튼만 받는다.
function canStartPan(event: PointerEvent<HTMLUListElement>): boolean {
  if (event.pointerType === 'touch') {
    return event.isPrimary
  }

  return event.pointerType === 'mouse' && event.button === 0 && event.target === event.currentTarget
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
