import { formatNumber } from '@dfragon/lib/number-format'
import { useState } from 'react'
import { formatSeoulDateTime, formatTimeAgo } from '#shared/lib/time-format'
import { BOARD_NOW, type BoardHistoryRecord } from './history.fixture'

const CHART_HEIGHT = 136
const VIEW_WIDTH = 460
const PAD_TOP = 12
const PAD_BOTTOM = 24
const PAD_LEFT = 54
const PAD_RIGHT = 14
function formatShortDate(iso: string): string {
  return iso.slice(5, 10)
}

function formatChartTime(iso: string): string {
  return formatTimeAgo(iso, BOARD_NOW)
}

function readNiceFactor(normalized: number): number {
  if (normalized <= 1) {
    return 1
  }

  if (normalized <= 2) {
    return 2
  }

  if (normalized <= 5) {
    return 5
  }

  return 10
}

function tickAnchorOf(index: number, count: number): 'start' | 'end' | 'middle' {
  if (index === 0) {
    return 'start'
  }

  if (index === count - 1) {
    return 'end'
  }

  return 'middle'
}

function readFame(record: BoardHistoryRecord): number {
  return record.fame
}

function readScore(record: BoardHistoryRecord): number {
  return record.score
}

function niceBounds(
  values: readonly number[]
): Readonly<{ min: number; max: number; ticks: readonly number[] }> {
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const span = rawMax - rawMin

  if (span === 0) {
    const pad = Math.max(1000, Math.round(rawMax * 0.02))
    const min = Math.floor((rawMin - pad) / 1000) * 1000
    const max = Math.ceil((rawMax + pad) / 1000) * 1000
    const ticks = [min, Math.round((min + max) / 2), max]

    return { min, max, ticks }
  }

  const stepBase = span / 2
  const magnitude = 10 ** Math.floor(Math.log10(stepBase))
  const normalized = stepBase / magnitude
  const factor = readNiceFactor(normalized)
  const step = factor * magnitude
  const min = Math.floor(rawMin / step) * step
  const max = Math.ceil(rawMax / step) * step
  const ticks: number[] = []

  for (let tick = min; tick <= max + step * 0.1; tick += step) {
    ticks.push(Math.round(tick))
  }

  return { min, max, ticks }
}

function smoothPath(points: readonly Readonly<{ x: number; y: number }>[]): string {
  if (points.length === 0) {
    return ''
  }

  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`
  }

  const segments = [`M ${points[0].x} ${points[0].y}`]

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]
    const current = points[index]
    const midX = (previous.x + current.x) / 2
    segments.push(`C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`)
  }

  return segments.join(' ')
}

function deltaText(current: number, previous: number | undefined): string | null {
  if (previous === undefined || current === previous) {
    return null
  }

  const diff = current - previous
  const sign = diff > 0 ? '+' : '-'

  return `${sign}${formatNumber(Math.abs(diff))}`
}

type ChartPoint = Readonly<{
  record: BoardHistoryRecord
  value: number
  previousValue: number | undefined
  x: number
  y: number
}>

function ChartPointMarker({
  point,
  color,
  plotHeight,
  isSelected,
  isHovered,
  onHover,
  onSelect
}: {
  point: ChartPoint
  color: string
  plotHeight: number
  isSelected: boolean
  isHovered: boolean
  onHover: (observedAt: string) => void
  onSelect: (observedAt: string) => void
}): React.JSX.Element {
  const markSize = isSelected || isHovered ? 8 : 5

  function handleMouseEnter(): void {
    onHover(point.record.observedAt)
  }

  function handleClick(): void {
    onSelect(point.record.observedAt)
  }

  return (
    <g className="cursor-pointer" onMouseEnter={handleMouseEnter} onClick={handleClick}>
      <rect x={point.x - 16} y={PAD_TOP} width={32} height={plotHeight} fill="transparent" />
      <rect
        x={point.x - markSize / 2}
        y={point.y - markSize / 2}
        width={markSize}
        height={markSize}
        rx={1.5}
        style={{
          fill: isSelected ? 'var(--color-canvas)' : color,
          stroke: color,
          strokeWidth: isSelected ? 2 : 0
        }}
      />
    </g>
  )
}

function CompactMetricChart({
  title,
  color,
  records,
  selectedAt,
  readValue,
  onSelect
}: {
  title: string
  color: string
  records: readonly BoardHistoryRecord[]
  selectedAt: string
  readValue: (record: BoardHistoryRecord) => number
  onSelect: (observedAt: string) => void
}): React.JSX.Element {
  const [hoveredAt, setHoveredAt] = useState<string | null>(null)
  const ordered = records.toReversed()
  const times = ordered.map((record) => Date.parse(record.observedAt))
  const minTime = times[0] ?? 0
  const maxTime = times.at(-1) ?? minTime
  const timeSpan = Math.max(1, maxTime - minTime)
  const values = ordered.map(readValue)
  const bounds = niceBounds(values)
  const plotBottom = CHART_HEIGHT - PAD_BOTTOM
  const plotWidth = VIEW_WIDTH - PAD_LEFT - PAD_RIGHT
  const plotHeight = plotBottom - PAD_TOP

  const points: ChartPoint[] = ordered.map((record, index) => {
    const ratioX = ordered.length === 1 ? 0.5 : (times[index] - minTime) / timeSpan
    const ratioY =
      bounds.max === bounds.min ? 0.5 : (values[index] - bounds.min) / (bounds.max - bounds.min)
    const previousValue = index > 0 ? values[index - 1] : undefined
    const value = values[index]
    const x = PAD_LEFT + ratioX * plotWidth
    const y = plotBottom - ratioY * plotHeight

    return { record, value, previousValue, x, y }
  })

  const activeAt = hoveredAt ?? selectedAt
  const activePoint = points.find(({ record }) => record.observedAt === activeAt) ?? points.at(-1)
  const activeDelta =
    activePoint !== undefined ? deltaText(activePoint.value, activePoint.previousValue) : null
  const xTickIndices =
    points.length <= 4
      ? points.map((_, index) => index)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1]

  function handleMouseLeave(): void {
    setHoveredAt(null)
  }

  return (
    <section aria-label={`${title} 추이`} className="flex min-w-0 flex-col">
      <div className="flex min-h-12 items-baseline justify-between gap-2 px-4 pt-3 pb-1">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {activePoint !== undefined && (
            <time
              dateTime={activePoint.record.observedAt}
              title={formatSeoulDateTime(activePoint.record.observedAt, BOARD_NOW)}
              className="text-xs tabular-nums text-fg-subtle"
            >
              {formatChartTime(activePoint.record.observedAt)}
            </time>
          )}
        </div>
        {activePoint !== undefined && (
          <div className="flex items-baseline gap-2 num">
            <span className="text-sm font-semibold" style={{ color }}>
              {formatNumber(activePoint.value)}
            </span>
            {activeDelta !== null && (
              <span
                className={`text-xs font-medium ${activeDelta.startsWith('+') ? 'text-game-increase' : 'text-game-decrease'}`}
              >
                {activeDelta}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="px-4 pb-3">
        <svg
          role="img"
          aria-label={`${title} 추이`}
          viewBox={`0 0 ${VIEW_WIDTH} ${CHART_HEIGHT}`}
          className="block h-[136px] w-full overflow-visible"
          onMouseLeave={handleMouseLeave}
        >
          {bounds.ticks.map((tick, index) => {
            const ratio =
              bounds.max === bounds.min ? 0.5 : (tick - bounds.min) / (bounds.max - bounds.min)
            const y = plotBottom - ratio * plotHeight

            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  x2={VIEW_WIDTH - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  className={index === 0 ? 'stroke-line-strong stroke-1' : 'stroke-inset stroke-1'}
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-fg-subtle font-mono text-2xs tabular-nums"
                >
                  {formatNumber(tick)}
                </text>
              </g>
            )
          })}
          {xTickIndices.map((index) => {
            const point = points[index]

            if (point === undefined) {
              return null
            }

            return (
              <text
                key={point.record.observedAt}
                x={point.x}
                y={CHART_HEIGHT - 4}
                textAnchor={tickAnchorOf(index, points.length)}
                className="fill-fg-subtle font-mono text-2xs tabular-nums"
              >
                {formatShortDate(point.record.observedAt)}
              </text>
            )
          })}
          {activePoint !== undefined && (
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={PAD_TOP}
              y2={plotBottom}
              className="stroke-line-strong stroke-1"
            />
          )}
          <path
            d={smoothPath(points)}
            fill="none"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ stroke: color }}
          />
          {points.map((point) => (
            <ChartPointMarker
              key={point.record.observedAt}
              point={point}
              color={color}
              plotHeight={plotHeight}
              isSelected={point.record.observedAt === selectedAt}
              isHovered={point.record.observedAt === hoveredAt}
              onHover={setHoveredAt}
              onSelect={onSelect}
            />
          ))}
        </svg>
      </div>
    </section>
  )
}

export function HistoryChartsStrip({
  records,
  selectedAt,
  scoreLabel,
  scoreColor,
  onSelect
}: {
  records: readonly BoardHistoryRecord[]
  selectedAt: string
  scoreLabel: string
  scoreColor: string
  onSelect: (observedAt: string) => void
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-2 divide-x divide-line border-b border-line max-sm:grid-cols-1 max-sm:divide-x-0 max-sm:divide-y">
      <CompactMetricChart
        title="명성"
        color="var(--color-game-fame)"
        records={records}
        selectedAt={selectedAt}
        readValue={readFame}
        onSelect={onSelect}
      />
      <CompactMetricChart
        title={scoreLabel}
        color={scoreColor}
        records={records}
        selectedAt={selectedAt}
        readValue={readScore}
        onSelect={onSelect}
      />
    </div>
  )
}
