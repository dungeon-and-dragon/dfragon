import { formatNumber } from '@dfragon/lib/number-format'
import { MotionChevron } from '@dfragon/ui'
import { useId, useState } from 'react'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import {
  type CharacterHistory,
  formatPoint,
  type HistoryPoint,
  type ScoreCalculator,
  toHistoryPoints,
  SCORE_TONES,
  toScoreView
} from '#entities/character'
import { formatSeoulDateTime } from '#shared/lib/time-format'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { StateMessage } from '#shared/ui/StateMessage'
import { LineChart } from '#shared/ui/chart/LineChart'
import { useCharacterHistory } from '#pages/character/api/useCharacterHistory'
import type { CharacterTabProps } from './character-tab-props'
import { historyTimeAxis } from './history/history-chart'
import { type Delta, deltaOf, formatOptional, integer, MISSING } from './history/history-format'
import { Heading, HistoryChanges, NameChanges } from './history/HistorySections'

const CHART_HEIGHT = 136
const RECENT_LIMIT = 10
const POINT_SKELETON_COUNT = 4
const APPROXIMATE_CLASS = 'border-b border-dotted border-fg-subtle'
const DELTA_TONES = { up: 'text-game-increase', down: 'text-game-decrease' } as const
const BADGE = 'badge border border-line bg-canvas text-fg-muted'

type ScoreLabel = ReturnType<typeof toScoreView>['label']

export function HistoryTab({ detail }: CharacterTabProps): React.JSX.Element {
  const { serverId, characterId } = detail.character
  const result = useCharacterHistory({ serverId, characterId })
  const { label } = toScoreView(detail.card)
  const calculator = detail.card?.role === 'buffer' ? 'buff' : 'equipment'

  switch (result.status) {
    case 'loading':
      return <HistorySkeleton />
    case 'error':
      return <StateMessage kind="error">이력을 받지 못했습니다.</StateMessage>
    case 'success':
      return (
        <HistoryContent
          key={`${serverId}/${characterId}`}
          history={result.value}
          calculator={calculator}
          scoreLabel={label}
        />
      )
  }
}

function HistoryContent({
  history,
  calculator,
  scoreLabel
}: {
  history: CharacterHistory
  calculator: ScoreCalculator
  scoreLabel: ScoreLabel
}): React.JSX.Element {
  const [selectedAt, setSelectedAt] = useState<string | null>(null)
  const points = toHistoryPoints(history, calculator, RECENT_LIMIT + 1)
  const recent = points.slice(0, RECENT_LIMIT)
  const selectedIndex = Math.max(
    0,
    recent.findIndex(({ observedAt }) => observedAt === selectedAt)
  )

  const selected = recent[selectedIndex]
  const buffer = calculator === 'buff'

  return (
    <div>
      {selected !== undefined ? (
        <>
          <HistoryCharts
            points={recent}
            selected={selected}
            previous={points[selectedIndex + 1]}
            scoreLabel={scoreLabel}
            scoreColor={buffer ? 'var(--color-score-buffer)' : 'var(--color-chart-1)'}
            onSelect={setSelectedAt}
          />
          <Heading title="히스토리" count={recent.length} />
          {recent.map((point, index) => (
            <HistoryRecord
              key={point.observedAt}
              point={point}
              previous={points[index + 1]}
              selected={point === selected}
              scoreLabel={scoreLabel}
              scoreTone={buffer ? SCORE_TONES.buffer : SCORE_TONES.dealer}
              onSelect={setSelectedAt}
            />
          ))}
        </>
      ) : (
        <p className="state">저장된 이력이 없습니다.</p>
      )}
      <NameChanges changes={history.nameChanges} />
    </div>
  )
}

function HistoryRecord({
  point,
  previous,
  selected,
  scoreLabel,
  scoreTone,
  onSelect
}: {
  point: HistoryPoint
  previous: HistoryPoint | undefined
  selected: boolean
  scoreLabel: ScoreLabel
  scoreTone: string
  onSelect: (at: string) => void
}): React.JSX.Element {
  const [showCode, setShowCode] = useState(false)
  const codeId = useId()
  const metricsId = useId()
  const skillCode = point.changedSections.includes('스킬') ? point.skillCode : null

  function toggleCode(): void {
    setShowCode((open) => !open)
  }

  function handleClick(): void {
    onSelect(point.observedAt)
  }

  return (
    <article
      className={`relative border-b border-line last:border-b-0 ${selected ? 'before:pointer-events-none before:absolute before:z-10 before:inset-y-0 before:left-0 before:w-[2px] before:bg-signal' : ''}`}
    >
      <div
        className={`relative flex items-center justify-between gap-4 px-4 py-3 transition-colors max-md:flex-col max-md:items-stretch max-md:gap-2 ${selected ? 'bg-inset' : 'bg-surface hover:bg-inset'}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={selected}
            aria-describedby={metricsId}
            onClick={handleClick}
            className="cursor-pointer text-left after:absolute after:inset-0 focus-ring-inset"
          >
            <RelativeTime
              at={point.observedAt}
              className="text-sm font-semibold whitespace-nowrap tabular-nums text-fg"
            />
          </button>
          {point.first && <span className={BADGE}>첫 저장</span>}
          {point.changedSections.map((section) =>
            section === '스킬' && skillCode !== null ? (
              <button
                key={section}
                type="button"
                className="badge relative cursor-pointer gap-1 border border-line bg-canvas text-signal hover:bg-inset focus-ring-inset"
                aria-expanded={showCode}
                aria-controls={showCode ? codeId : undefined}
                onClick={toggleCode}
              >
                스킬 변경
                <MotionChevron variant="flip" open={showCode} className="size-icon-sm" />
              </button>
            ) : (
              <span key={section} className={BADGE}>{`${section} 변경`}</span>
            )
          )}
        </div>
        <div
          id={metricsId}
          className="grid shrink-0 grid-cols-[120px_156px_112px_88px] gap-x-4 max-md:grid-cols-[1fr_1.35fr_1fr_0.75fr] max-md:gap-x-2"
        >
          <Metric
            label="명성"
            value={formatOptional(point.fame)}
            tone="text-game-fame"
            delta={deltaOf(point.fame, previous?.fame)}
          />
          <Metric
            label={scoreLabel}
            value={formatOptional(point.score)}
            tone={scoreTone}
            delta={deltaOf(point.score, previous?.score)}
            approximate={point.approximate}
            approximateDelta={point.approximate || previous?.approximate === true}
          />
          <Metric
            label="세트"
            value={point.setPoint !== null ? formatPoint(point.setPoint) : MISSING}
            delta={deltaOf(point.setPoint, previous?.setPoint, formatPoint)}
          />
          <Metric
            label="안개"
            value={point.mistLevel !== null ? `Lv ${formatNumber(point.mistLevel)}` : MISSING}
            delta={deltaOf(point.mistLevel, previous?.mistLevel)}
          />
        </div>
      </div>
      {showCode && skillCode !== null && (
        <div id={codeId} className="flex items-center gap-3 border-t border-line px-4 py-3">
          <code className="min-w-0 grow select-all text-xs wrap-anywhere text-fg-muted">
            {skillCode}
          </code>
          <ClipboardCopyButton text={skillCode} label="코드 복사" />
        </div>
      )}
      <HistoryChanges
        items={point.items}
        avatarChanges={point.avatarChanges}
        oathChanges={point.oathChanges}
      />
    </article>
  )
}

function MetricDelta({
  delta,
  approximate
}: {
  delta: Delta
  approximate?: boolean
}): React.JSX.Element | null {
  if (delta.direction === null) {
    return null
  }

  return (
    <span
      className={`num text-xs font-medium ${DELTA_TONES[delta.direction]} ${approximate ? APPROXIMATE_CLASS : ''}`}
      title={approximate ? '근사값' : undefined}
    >
      {delta.text}
    </span>
  )
}

function Metric({
  label,
  value,
  tone = 'text-fg',
  delta,
  approximate,
  approximateDelta
}: {
  label: string
  value: string
  tone?: string
  delta: Delta
  approximate?: boolean
  approximateDelta?: boolean
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 flex-col items-start justify-end whitespace-nowrap">
      <span className="flex flex-wrap items-baseline gap-x-1">
        <span className="text-2xs text-fg-subtle">{label}</span>
        <MetricDelta delta={delta} approximate={approximateDelta} />
      </span>
      <span
        className={`num text-sm font-semibold ${tone} ${approximate ? APPROXIMATE_CLASS : ''}`}
        title={approximate ? '근사값' : undefined}
      >
        {value}
      </span>
    </span>
  )
}

function HistoryCharts({
  points,
  selected,
  previous,
  scoreLabel,
  scoreColor,
  onSelect
}: {
  points: readonly HistoryPoint[]
  selected: HistoryPoint
  previous: HistoryPoint | undefined
  scoreLabel: ScoreLabel
  scoreColor: string
  onSelect: (at: string) => void
}): React.JSX.Element {
  const [now] = useState(Date.now)
  const ordered = points.toReversed()
  const entries = ordered.map(({ observedAt }) => {
    const title = formatSeoulDateTime(observedAt, now)
    const at = Date.parse(observedAt)

    return { key: observedAt, title, at }
  })

  const timeAxis = historyTimeAxis(entries.map(({ at }) => at))
  const x = entries.map((entry) => {
    const tick = timeAxis.formatTick(entry.at)

    return { ...entry, tick }
  })

  const charts = [
    { key: 'fame', name: '명성', color: 'var(--color-game-fame)' },
    { key: 'score', name: scoreLabel, color: scoreColor }
  ] as const

  return (
    <div className="grid grid-cols-2 divide-x divide-line border-b border-line max-sm:grid-cols-1 max-sm:divide-x-0 max-sm:divide-y">
      {charts.map(({ key, name, color }) => {
        const values = ordered.map((point) => point[key])
        const approximate = key === 'score' && selected.approximate
        const approximateDelta =
          key === 'score' && (selected.approximate || previous?.approximate === true)

        return (
          <section key={key} aria-label={`${name} 추이`} className="flex min-w-0 flex-col">
            <div className="flex items-baseline justify-between gap-2 px-4 pt-3">
              <div className="flex items-baseline gap-2">
                <h3 className="m-0 text-sm font-semibold text-fg">{name}</h3>
                <RelativeTime
                  at={selected.observedAt}
                  className="text-xs tabular-nums text-fg-subtle"
                />
              </div>
              <div className="flex items-baseline gap-2">
                <span
                  className={`num text-sm font-semibold ${approximate ? APPROXIMATE_CLASS : ''}`}
                  style={{ color }}
                  title={approximate ? '근사값' : undefined}
                >
                  {formatOptional(selected[key])}
                </span>
                <MetricDelta
                  delta={deltaOf(selected[key], previous?.[key])}
                  approximate={approximateDelta}
                />
              </div>
            </div>
            <LineChart
              label={`${name} 추이`}
              x={x}
              series={[{ key, name, color, values }]}
              formatTick={integer.format}
              formatValue={integer.format}
              height={CHART_HEIGHT}
              timeAxis={timeAxis}
              selectedKey={selected.observedAt}
              onSelect={onSelect}
              fitValues
            />
          </section>
        )
      })}
    </div>
  )
}

function HistorySkeleton(): React.JSX.Element {
  return (
    <div aria-busy="true">
      <div
        aria-hidden="true"
        className="grid grid-cols-2 gap-4 border-b border-line p-4 max-sm:grid-cols-1"
      >
        <span className="skeleton h-[136px]" />
        <span className="skeleton h-[136px]" />
      </div>
      <div aria-hidden="true" className="flex flex-col gap-2 p-4">
        {Array.from({ length: POINT_SKELETON_COUNT }, (_, index) => (
          <span key={index} className="skeleton h-16" />
        ))}
      </div>
    </div>
  )
}
