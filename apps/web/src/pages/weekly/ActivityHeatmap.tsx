import { Tabs, Tooltip } from '@dfragon/ui'
import { type ComponentProps, type RefObject, useLayoutEffect, useRef, useState } from 'react'
import type { ActivitySummary, AdventureActivity } from '#entities/adventure-guild'
import {
  enhancementTextClasses,
  RarityBadge,
  rarityTextClasses,
  raritySolidClasses
} from '#entities/character'
import {
  type AdventureActivityResult,
  type AdventureActivitySeasonDaysResult,
  useAdventureActivity,
  useAdventureActivitySeasonDays
} from './api/useAdventureActivity'
import {
  type ActivityDay,
  type ActivityKind,
  buildHeatmapWeeks,
  dayCount,
  type HeatmapDay,
  type HeatmapWeek,
  heatLevel,
  levelThresholds,
  type RingHighlight,
  ringHighlight,
  type SeasonRange
} from './activity-heatmap'
import { ActivityDayDetail } from './ActivityDayDetail'
import { useHeatmapRingSpin } from './animations/useHeatmapRingSpin'
import { useHeatmapTooltipSlide } from './animations/useHeatmapTooltipSlide'
import { useHeatmapWheelScroll } from './animations/useHeatmapWheelScroll'
import { formatMonthDay } from './season-format'
import { seasonHasLegion } from './season-legion'
import { seasonHasOaths } from './season-oath'
import { type RarityCounts, rarityTotal } from './rarity-counts'

const KINDS: readonly Readonly<{ kind: ActivityKind; label: string; cellLabel: string }>[] = [
  { kind: 'all', label: '전체', cellLabel: '활동' },
  { kind: 'raid', label: '레이드', cellLabel: '레이드 클리어' },
  { kind: 'legion', label: '레기온', cellLabel: '레기온 클리어' },
  { kind: 'item', label: '아이템', cellLabel: '아이템' },
  { kind: 'enhance', label: '강화', cellLabel: '강화 시도' }
]

const ROW_LABELS = ['목', '', '토', '', '월', '', '수']

const KIND_TONES: Readonly<Record<ActivityKind, string>> = {
  all: 'text-fg',
  raid: 'text-fg-success',
  legion: 'text-fg-success',
  item: raritySolidClasses.epic,
  enhance: enhancementTextClasses.enhance
}
const LEVEL_FILLS = [
  'bg-inset',
  'bg-[color-mix(in_srgb,currentColor_22%,var(--color-inset))]',
  'bg-[color-mix(in_srgb,currentColor_46%,var(--color-inset))]',
  'bg-[color-mix(in_srgb,currentColor_73%,var(--color-inset))]',
  'bg-current'
]

// GitHub contribution 그래프처럼 칸 크기를 고정하고, 범례 견본과 같은 12px로 둔다.
const CELL = 'relative box-border block size-3 rounded-badge'
const ROWS = 'grid-rows-[14px_repeat(7,12px)]'
const LABEL = 'text-2xs whitespace-nowrap text-fg-subtle'
const BOX = 'section min-w-0 py-0'

// gsap이 heatmap 격자에 --heatmap-ring-angle을 돌리고, 테두리가 상속받아 각도로 쓴다.
const RING =
  'pointer-events-none absolute rounded-badge [mask-clip:content-box,border-box] [mask-composite:exclude] [mask-image:linear-gradient(#000_0_0),linear-gradient(#000_0_0)]'
const RING_FRAMES: Readonly<Record<'frame' | 'glow', string>> = {
  frame: '-inset-[3px] p-[2px]',
  glow: '-inset-1 p-[3px] opacity-35 blur-[3px]'
}
const RING_FILLS: Readonly<Record<RingHighlight, string>> = {
  primeval:
    'bg-[image:conic-gradient(from_calc(var(--heatmap-ring-angle,0)*1deg),color-mix(in_srgb,var(--color-rarity-primordial-start)_45%,transparent)_0deg,color-mix(in_srgb,var(--color-rarity-primordial-end)_45%,transparent)_220deg,var(--color-rarity-primordial-start)_290deg,var(--color-rarity-primordial-end)_345deg,color-mix(in_srgb,var(--color-rarity-primordial-start)_45%,transparent)_360deg)]',
  mythic:
    'bg-[image:conic-gradient(from_calc(var(--heatmap-ring-angle,0)*1deg),color-mix(in_srgb,var(--color-rarity-mythic-start)_45%,transparent)_0deg,color-mix(in_srgb,var(--color-rarity-mythic-end)_45%,transparent)_220deg,var(--color-rarity-mythic-start)_290deg,var(--color-rarity-mythic-end)_345deg,color-mix(in_srgb,var(--color-rarity-mythic-start)_45%,transparent)_360deg)]'
}

const RING_LABELS = { primeval: '태초', mythic: '신화' } as const

const numberFormat = new Intl.NumberFormat('ko-KR')

type CellPayload = Readonly<{ date: string }>
type CellTooltip = ReturnType<typeof Tooltip.createHandle<CellPayload>>
type CellTooltipOpenChange = NonNullable<
  ComponentProps<typeof Tooltip.Root<CellPayload>>['onOpenChange']
>

// 칸 사이 4px 간격을 지나는 동안 닫히지 않을 만큼만 기다리고, 칸 영역을 벗어나면 곧 닫는다.
const CELL_TOOLTIP_CLOSE_DELAY = 100

function isActivityKind(value: unknown): value is ActivityKind {
  return KINDS.some(({ kind }) => kind === value)
}

function unitOf(kind: ActivityKind): string {
  if (kind === 'item') {
    return '개'
  }

  return '회'
}

function cellLabel(
  kind: ActivityKind,
  date: string,
  day: ActivityDay | undefined,
  highlight: RingHighlight | undefined
): string {
  const { cellLabel: name } = KINDS.find((entry) => entry.kind === kind)!
  if (day === undefined) {
    return `${formatMonthDay(date)} ${name} 0`
  }

  const label = `${formatMonthDay(date)} ${name} ${dayCount(day, kind)}`

  if (highlight === undefined) {
    return label
  }

  if (kind === 'enhance') {
    return `${label}, 10증폭이나 12강 이상 도전`
  }

  return `${label}, ${RING_LABELS[highlight]}`
}

function Legend({
  kind,
  thresholds
}: {
  kind: ActivityKind
  thresholds: readonly number[]
}): React.JSX.Element | null {
  const top = thresholds.at(-1)
  if (top === undefined) {
    return null
  }

  return (
    <div aria-hidden="true" className="ms-auto flex items-center gap-1 num text-2xs text-fg-subtle">
      0
      {LEVEL_FILLS.map((fill, index) => (
        <span key={index} className={`size-3 rounded-badge ${KIND_TONES[kind]} ${fill}`} />
      ))}
      {numberFormat.format(top)}
      {unitOf(kind)} 이상
    </div>
  )
}

// 서약 뱃지까지 붙는 시즌만 좁은 폭에서 뱃지를 줄바꿈하고, 옛 시즌 뱃지 줄은 그대로 둔다.
function RarityTags({
  counts,
  prefix,
  wrap
}: {
  counts: RarityCounts
  prefix: string
  wrap: boolean
}): React.JSX.Element | null {
  const { legendary, epic, primeval, mythic = 0 } = counts

  if (rarityTotal(counts) === 0) {
    return null
  }

  return (
    <span className={wrap ? 'flex flex-wrap gap-2 tabular-nums' : 'flex gap-2 tabular-nums'}>
      {legendary > 0 && (
        <RarityBadge rarity="legendary">
          {prefix}레전더리 {numberFormat.format(legendary)}
        </RarityBadge>
      )}
      {epic > 0 && (
        <RarityBadge rarity="epic">
          {prefix}에픽 {numberFormat.format(epic)}
        </RarityBadge>
      )}
      {primeval > 0 && (
        <RarityBadge rarity="primordial">
          <span className={rarityTextClasses.primordial}>
            {prefix}태초 {numberFormat.format(primeval)}
          </span>
        </RarityBadge>
      )}
      {mythic > 0 && (
        <RarityBadge rarity="mythic">
          <span className={rarityTextClasses.mythic}>
            {prefix}신화 {numberFormat.format(mythic)}
          </span>
        </RarityBadge>
      )}
    </span>
  )
}

function ItemTags({
  summary,
  hasOaths
}: {
  summary: ActivitySummary
  hasOaths: boolean
}): React.JSX.Element | null {
  if (!hasOaths) {
    return <RarityTags counts={summary.items} prefix="" wrap={false} />
  }

  const hasDivider = rarityTotal(summary.items) > 0 && rarityTotal(summary.oaths) > 0

  return (
    <span className="flex flex-wrap gap-2">
      <RarityTags counts={summary.items} prefix="" wrap />
      {hasDivider && <span aria-hidden="true" className="w-px self-stretch bg-line" />}
      <RarityTags counts={summary.oaths} prefix="서약 " wrap />
    </span>
  )
}

function Ring({ highlight }: { highlight: RingHighlight }): React.JSX.Element {
  return (
    <>
      <i aria-hidden="true" className={`${RING} ${RING_FRAMES.glow} ${RING_FILLS[highlight]}`} />
      <i aria-hidden="true" className={`${RING} ${RING_FRAMES.frame} ${RING_FILLS[highlight]}`} />
    </>
  )
}

function HeatmapCell({
  cell,
  kind,
  day,
  level,
  tooltip,
  countOnly
}: {
  cell: HeatmapDay
  kind: ActivityKind
  day: ActivityDay | undefined
  level: number
  tooltip: CellTooltip
  countOnly: boolean
}): React.JSX.Element {
  if (cell.state === 'outside') {
    return <span aria-hidden="true" />
  }

  if (cell.state === 'future') {
    return <span aria-hidden="true" className={`${CELL} border border-dashed border-line`} />
  }

  const active = day !== undefined && dayCount(day, kind) > 0
  const highlight = day === undefined || countOnly ? undefined : ringHighlight(day, kind)
  const todayOutline = cell.today ? ' outline-1 outline-offset-1 outline-fg' : ''
  const activeHover = active
    ? ' cursor-default transition-shadow hover:shadow-[0_0_0_2px_var(--color-fg)]'
    : ''
  const props = {
    role: 'img',
    'aria-label': cellLabel(kind, cell.date, day, highlight),
    className: `${CELL} ${KIND_TONES[kind]} ${LEVEL_FILLS[level]}${todayOutline}${activeHover}`
  }

  if (!active) {
    return <span {...props} />
  }

  return (
    <Tooltip.Trigger
      handle={tooltip}
      payload={{ date: cell.date }}
      delay={0}
      closeDelay={CELL_TOOLTIP_CLOSE_DELAY}
      render={<span {...props} />}
    >
      {highlight !== undefined && <Ring highlight={highlight} />}
    </Tooltip.Trigger>
  )
}

function HeatmapGrid({
  kind,
  weeks,
  days,
  thresholds,
  tooltip,
  countOnly
}: {
  kind: ActivityKind
  weeks: readonly HeatmapWeek[]
  days: ReadonlyMap<string, ActivityDay>
  thresholds: readonly number[]
  tooltip: CellTooltip
  countOnly: boolean
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const hasRing =
    !countOnly && [...days.values()].some((day) => ringHighlight(day, kind) !== undefined)
  useHeatmapRingSpin(ref, hasRing)

  return (
    <div
      ref={ref}
      className={`grid w-max grid-flow-col auto-cols-[12px] items-center gap-1 ${ROWS}`}
    >
      {weeks.flatMap((week, weekIndex) => [
        <span key={`month-${weekIndex}`} aria-hidden="true" className={LABEL}>
          {week.month !== undefined && `${week.month}월`}
        </span>,
        ...week.days.map((cell, dayIndex) => {
          const day = cell.state === 'day' ? days.get(cell.date) : undefined

          return (
            <HeatmapCell
              key={`${weekIndex}-${dayIndex}`}
              cell={cell}
              kind={kind}
              day={day}
              level={day !== undefined ? heatLevel(dayCount(day, kind), thresholds) : 0}
              tooltip={tooltip}
              countOnly={countOnly}
            />
          )
        })
      ])}
    </div>
  )
}

function CellTooltipPopup({
  date,
  kind,
  seasonDays,
  hasOaths
}: {
  date: string
  kind: ActivityKind
  seasonDays: AdventureActivitySeasonDaysResult
  hasOaths: boolean
}): React.JSX.Element {
  const popupRef = useHeatmapTooltipSlide(date)

  return (
    <Tooltip.Popup ref={popupRef} side="top" sideOffset={8}>
      <ActivityDayDetail date={date} kind={kind} seasonDays={seasonDays} hasOaths={hasOaths} />
    </Tooltip.Popup>
  )
}

function CountTooltipPopup({
  kind,
  date,
  count
}: {
  kind: ActivityKind
  date: string
  count: number
}) {
  const popupRef = useHeatmapTooltipSlide(date)

  return (
    <Tooltip.Popup ref={popupRef} side="top" sideOffset={8}>
      <div className="tooltip-card tooltip-card-section">
        <div className="tooltip-card-row gap-4">
          <span>{formatMonthDay(date)}</span>
          <b className="num">
            {numberFormat.format(count)}
            {unitOf(kind)}
          </b>
        </div>
      </div>
    </Tooltip.Popup>
  )
}

function DayLabels(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={`grid shrink-0 grid-cols-[24px] items-center gap-y-1 py-1 ${ROWS}`}
    >
      <span />
      {ROW_LABELS.map((label, index) => (
        <span key={index} className={LABEL}>
          {label}
        </span>
      ))}
    </div>
  )
}

// GitHub처럼 가장 최근 주가 보이게 한다. 받아 둔 시즌으로 돌아가면 패널을 새로 그리지 않으므로 시즌마다 맞춘다.
function useScrollToLatest(ref: RefObject<HTMLElement | null>, seasonId: number): void {
  useLayoutEffect(() => {
    const element = ref.current
    if (element == null) {
      return
    }

    element.scrollLeft = element.scrollWidth
  }, [ref, seasonId])
}

type HeatmapPanelProps = {
  activity: AdventureActivity
  season: SeasonRange
  kind: ActivityKind
  now: number
}

function OwnedHeatmapPanel({
  adventureName,
  ...props
}: HeatmapPanelProps & { adventureName: string }) {
  const seasonDays = useAdventureActivitySeasonDays(adventureName, props.season.id)

  return <HeatmapPanel {...props} seasonDays={seasonDays} />
}

function HeatmapPanel({
  activity,
  season,
  kind,
  now,
  seasonDays
}: HeatmapPanelProps & { seasonDays?: AdventureActivitySeasonDaysResult }): React.JSX.Element {
  const [tooltip] = useState(() => Tooltip.createHandle<CellPayload>())
  const openedByTap = useRef(false)
  const hasOaths = seasonHasOaths(season.id)
  const weeks = buildHeatmapWeeks(season, now)
  const days = new Map(activity.days.map((day) => [day.date, day]))
  const thresholds = levelThresholds(activity.days.map((day) => dayCount(day, kind)))
  const scroller = useRef<HTMLDivElement>(null)
  useScrollToLatest(scroller, season.id)
  useHeatmapWheelScroll(scroller)

  const handleTooltipOpenChange: CellTooltipOpenChange = (open, details) => {
    // 터치에서 파생된 mouseleave가 탭으로 연 툴팁을 바로 닫지 않게 한다.
    if (!open && openedByTap.current && details.reason === 'trigger-hover') {
      details.cancel()

      return
    }

    openedByTap.current = open && details.reason === 'imperative-action'
  }

  function handleScroll(): void {
    if (openedByTap.current) {
      tooltip.close()
    }
  }

  return (
    <>
      <div className="flex min-h-[18px] items-center justify-between gap-4 px-4 pt-6 max-sm:pt-4">
        {kind === 'item' && <ItemTags summary={activity.summary} hasOaths={hasOaths} />}
        <Legend kind={kind} thresholds={thresholds} />
      </div>
      <div className="flex px-4 pt-3 pb-6 max-sm:pb-4">
        <DayLabels />
        {/* 테두리 빛(칸 밖 4px)과 마우스 테두리가 스크롤 영역에 잘리지 않게 둔다. */}
        <div
          ref={scroller}
          onScroll={handleScroll}
          className="min-w-0 overflow-x-auto py-1 pr-3 pl-1"
        >
          <HeatmapGrid
            kind={kind}
            weeks={weeks}
            days={days}
            thresholds={thresholds}
            tooltip={tooltip}
            countOnly={seasonDays === undefined}
          />
        </div>
      </div>
      <Tooltip.Root handle={tooltip} onOpenChange={handleTooltipOpenChange} disableHoverablePopup>
        {({ payload }) => {
          if (payload === undefined) {
            return null
          }

          if (seasonDays !== undefined) {
            return (
              <CellTooltipPopup
                date={payload.date}
                kind={kind}
                seasonDays={seasonDays}
                hasOaths={hasOaths}
              />
            )
          }

          const day = days.get(payload.date)

          return (
            <CountTooltipPopup
              kind={kind}
              date={payload.date}
              count={day !== undefined ? dayCount(day, kind) : 0}
            />
          )
        }}
      </Tooltip.Root>
    </>
  )
}

export function ActivityHeatmap({
  adventureName,
  season
}: {
  adventureName: string
  season: number | undefined
}): React.JSX.Element | null {
  const result = useAdventureActivity(adventureName, season)

  return <ActivityHeatmapView adventureName={adventureName} season={season} result={result} />
}

export function ActivityHeatmapView({
  adventureName,
  season,
  result
}: {
  adventureName?: string
  season: number | undefined
  result: AdventureActivityResult
}): React.JSX.Element | null {
  const [kind, setKind] = useState<ActivityKind>('all')
  const [now] = useState(Date.now)
  const loadedSeasonId = result.status === 'success' ? result.value.season?.id : undefined
  const seasonId = season ?? loadedSeasonId
  const hasLegion = seasonHasLegion(seasonId)
  if (!hasLegion && kind === 'legion') {
    setKind('all')
  }

  if (result.status === 'error') {
    return null
  }

  const activity = result.status === 'success' && !result.previous ? result.value : undefined
  if (activity === undefined) {
    return <div aria-hidden="true" className={`${BOX} min-h-[280px]`} />
  }

  const range = activity.season
  if (range === null) {
    return null
  }
  const kinds = hasLegion ? KINDS : KINDS.filter(({ kind: entryKind }) => entryKind !== 'legion')

  function handleValueChange(value: unknown): void {
    if (isActivityKind(value)) {
      setKind(value)
    }
  }

  return (
    <Tabs.Root
      value={kind}
      onValueChange={handleValueChange}
      render={<section aria-label="시즌 활동" />}
      className={BOX}
    >
      <Tabs.List aria-label="활동 종류">
        {kinds.map(({ kind: tabKind, label }) => (
          <Tabs.Tab key={tabKind} value={tabKind}>
            {label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {kinds.map(({ kind: panelKind }) => (
        <Tabs.Panel key={panelKind} value={panelKind} className="min-w-0 outline-none">
          {adventureName !== undefined ? (
            <OwnedHeatmapPanel
              adventureName={adventureName}
              activity={activity}
              season={range}
              kind={panelKind}
              now={now}
            />
          ) : (
            <HeatmapPanel activity={activity} season={range} kind={panelKind} now={now} />
          )}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}
