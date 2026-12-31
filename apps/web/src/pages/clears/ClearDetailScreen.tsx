import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { ChipGroup } from '@dfragon/ui'
import type { ReactNode } from 'react'
import { BarLineChart } from '#shared/ui/chart/BarLineChart'
import { BoxPlotChart } from '#shared/ui/chart/BoxPlot'
import { ChartLegend } from '#shared/ui/chart/ChartLegend'
import { useLegendToggle } from '#shared/ui/chart/useLegendToggle'
import { Columns } from '#shared/ui/chart/Columns'
import { RowBars } from '#shared/ui/chart/RowBars'
import { Sankey } from '#shared/ui/chart/Sankey'
import { SplitBar } from '#shared/ui/chart/SplitBar'
import {
  type ClearContent,
  type ClearContentStats,
  type ClearWeek,
  type ClearWeekOverWeek,
  shareText
} from '#entities/ranking'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  fameBandChart,
  findGroup,
  findStage,
  ratioBars,
  SCORE_BAND_METRIC_CHOICES,
  scoreBandColumns,
  type SplitCard,
  type SplitRow,
  stageChoices,
  streakColumns,
  weekGroupRows,
  weeklyClearChart,
  weekMoveSankey,
  weekNumberText,
  weekOverWeekCard
} from './clear-detail'
import { clearContentsOf, type GroupedContent, KIND_LABELS } from './clear-groups'
import { bandScoreKindChoices, formatScoreTick, scoreKindChoices } from './clear-scores'
import { useChoice } from './hooks/useChoice'
import {
  adventureColumns,
  type ContentCard,
  contentCards,
  findOverviewWeek,
  hasClearTimes,
  type OverviewWeek,
  rateOf,
  splitAdventureColumns,
  weekChangeOf,
  weekOf
} from './clear-overview'
import { seoulDateOf } from './clear-weeks'
import { ClearChangeValue, ClearContentCards } from './components/ClearContentCards'
import { ClearScreenSkeleton, ClearStatsSkeleton } from './components/ClearSkeleton'
import { ClearJobTable } from './components/ClearJobTable'
import { ClearTimePanel, ClearTitle, Panel } from './components/ClearPanel'
import { clearClasses } from './components/clear-classes'
import { ClearWeekWheel } from './components/ClearWeekWheel'
import { useClearContentStats, useClearStats } from './api/useClearStats'

// 운영에서 17명 이상 모험단이 164명까지 길게 퍼져 있어 한 칸으로 몰지 않고 구간으로 나눈다.
const DETAIL_LAST_SINGLE_ADVENTURE_SIZE = 16
const DETAIL_ADVENTURE_RANGE_STARTS = [17, 20, 25, 30, 40, 50]
const DETAIL_FRONT_ADVENTURE_COLUMNS = 5
const DETAIL_TOP_ADVENTURE_COUNT = 3
const WIDE_PANEL = 2
// 1440×900 창에서 스크롤 없이 첫 줄 차트의 아래 끝까지 보이게 공용 기본 높이보다 낮춘다.
const FIRST_ROW_CHART_HEIGHT = 180
const TONE_CLASSES = { up: 'text-fg-success', down: 'text-fg-danger' } as const

const integer = numberFormatter()

function formatInteger(value: number): string {
  return integer.format(value)
}

function formatRateTick(value: number): string {
  return `${formatNumber(value)}%`
}

function formatRateValue(value: number): string {
  return `${formatNumber(value.toFixed(1))}%`
}

const CHART_FORMATS = {
  barTick: formatInteger,
  barValue: formatInteger,
  lineTick: formatRateTick,
  lineValue: formatRateValue
}
const FAME_BAND_HIDDEN_KEYS = ['population']

type DetailHandlers = Readonly<{
  onStageSelect: ((stage: string) => void) | undefined
  onWeekSelect: (weekStart: string, stage: string | undefined) => void
  onContentOpen: (contentKey: string, week: string) => void
}>

export function ClearDetailScreen({
  contentKey,
  stage,
  week,
  ...handlers
}: DetailHandlers &
  Readonly<{
    contentKey: string
    stage: string | undefined
    week: string | undefined
  }>): React.JSX.Element {
  const result = useClearStats()
  switch (result.status) {
    case 'loading':
      return <ClearScreenSkeleton />
    case 'error':
      return (
        <div className={clearClasses.screen}>
          <ClearTitle />
          <p role="alert" className={clearClasses.state}>
            {result.message}
          </p>
        </div>
      )
    case 'success': {
      const contents = clearContentsOf(result.value)
      const group = findGroup(contents, contentKey)
      const chosen = group !== undefined ? findStage(group, stage, week) : undefined
      const selected =
        chosen !== undefined ? findOverviewWeek(chosen.content.weeks, week) : undefined
      if (group === undefined || chosen === undefined || selected === undefined) {
        return (
          <div className={clearClasses.screen}>
            <ClearTitle />
            <p className={clearClasses.empty}>수집 기록이 없습니다.</p>
          </div>
        )
      }

      return (
        <Detail
          contents={contents}
          group={group}
          chosen={chosen}
          selected={selected}
          {...handlers}
        />
      )
    }
  }
}

function Detail({
  contents,
  group,
  chosen,
  selected,
  onStageSelect,
  onWeekSelect,
  onContentOpen
}: DetailHandlers &
  Readonly<{
    contents: readonly ClearContent[]
    group: readonly GroupedContent[]
    chosen: GroupedContent
    selected: OverviewWeek
  }>): React.JSX.Element {
  const { content, place } = chosen
  const { weekStart } = selected
  const week = weekOf(content, weekStart)
  const result = useClearContentStats(content.id, weekStart)
  const clearedAdventures =
    result.status === 'success'
      ? result.value.adventures.reduce((sum, { adventures }) => sum + adventures, 0)
      : null

  function selectWeek(next: string): void {
    onWeekSelect(next, place.choice?.slug)
  }

  function openCard(card: ContentCard): void {
    onContentOpen(card.key, weekStart)
  }

  return (
    <div className={clearClasses.screen}>
      <ClearTitle summary={week} />
      <ClearContentCards
        key={weekStart}
        cards={contentCards(contents, weekStart)}
        selectedKey={place.group.key}
        onOpen={openCard}
      />
      <ContentHead
        group={group}
        chosen={chosen}
        selected={selected}
        week={week}
        clearedAdventures={clearedAdventures}
        onStageSelect={onStageSelect}
        onWeekSelect={selectWeek}
      />
      {result.status === 'loading' && <ClearStatsSkeleton />}
      {result.status === 'error' && (
        <p role="alert" className={clearClasses.state}>
          {result.message}
        </p>
      )}
      {result.status === 'success' && week !== undefined && (
        <DetailStats stats={result.value} content={content} week={week} />
      )}
    </div>
  )
}

function ContentHead({
  group,
  chosen: { content, place },
  selected,
  week,
  clearedAdventures,
  onStageSelect,
  onWeekSelect
}: Readonly<{
  group: readonly GroupedContent[]
  chosen: GroupedContent
  selected: OverviewWeek
  week: ClearWeek | undefined
  clearedAdventures: number | null
  onStageSelect: DetailHandlers['onStageSelect']
  onWeekSelect: (weekStart: string) => void
}>): React.JSX.Element {
  const choices = stageChoices(group).map(({ slug, label }) => ({ value: slug, label }))
  const rate = week !== undefined ? rateOf(week) : null
  const change = rate !== null ? weekChangeOf(content, selected.weekStart, rate) : null
  const kind = `${KIND_LABELS[content.kind]} · 출시 ${seoulDateOf(Date.parse(content.releasedAt))}`

  function weekLabelOf(weekStart: string): string {
    return weekNumberText(weekStart, content.releasedAt)
  }

  return (
    <section aria-label="컨텐츠" className="section flex flex-wrap items-center gap-6 px-4">
      <div className="flex flex-col gap-1">
        <span className="label tabular-nums">{kind}</span>
        <h2 className="screen-title">{place.group.name}</h2>
      </div>
      {place.choice !== null && onStageSelect !== undefined && (
        <SegmentedChips>
          <ChipGroup
            aria-label="단계"
            items={choices}
            value={place.choice.slug}
            size="md"
            onValueChange={onStageSelect}
          />
        </SegmentedChips>
      )}
      {week !== undefined && (
        <dl className="ml-auto flex gap-6">
          <Figure
            label="클리어 캐릭터"
            value={integer.format(week.cleared)}
            share={shareOf(week.cleared, week.population)}
          />
          <Figure
            label="클리어 모험단"
            value={clearedAdventures !== null ? integer.format(clearedAdventures) : '—'}
            share={
              clearedAdventures !== null
                ? shareOf(clearedAdventures, week.adventurePopulation)
                : undefined
            }
          />
          {change !== null && (
            <Figure
              label="지난주 대비"
              value={<ClearChangeValue change={change} />}
              tone={change.trend === 'flat' ? undefined : change.trend}
            />
          )}
        </dl>
      )}
      <ClearWeekWheel
        weeks={content.weeks}
        selected={selected}
        labelOf={weekLabelOf}
        onSelect={onWeekSelect}
      />
    </section>
  )
}

// 수집이 모험단 분모를 세기 전에 저장한 주는 비율을 보이지 않는다.
function shareOf(count: number, total: number | null): string | undefined {
  if (total === null) {
    return undefined
  }

  return shareText(count, total)
}

function Figure({
  label,
  value,
  share,
  tone
}: Readonly<{
  label: string
  value: ReactNode
  share?: string | undefined
  tone?: 'up' | 'down'
}>): React.JSX.Element {
  return (
    <div className="stat">
      <dt className="stat-label">{label}</dt>
      <dd className={`stat-value ${tone !== undefined ? TONE_CLASSES[tone] : ''}`}>
        {value}
        {share !== undefined && (
          <span className="text-sm font-medium text-fg-subtle"> {share}</span>
        )}
      </dd>
    </div>
  )
}

export function DetailStats({
  stats,
  content,
  week,
  showsScoreBands = true
}: Readonly<{
  stats: ClearContentStats
  content: ClearContent
  week: ClearWeek
  showsScoreBands?: boolean
}>): React.JSX.Element {
  const { releasedAt } = content
  const weekly = weeklyClearChart(stats, releasedAt)
  const fameBands = fameBandChart(stats)
  const groupRows =
    stats.weekOverWeek !== null ? weekGroupRows(stats.weekOverWeek, ({ fame }) => fame) : []
  const streaks = streakColumns(stats.streaks)
  // 챌린지 클리어는 보상 칭호를 꺼낸 기록이라 배율이 없다.
  const ratios = stats.kind !== 'challenge' ? ratioBars(week) : []
  const adventures = splitAdventureColumns(
    adventureColumns(
      stats.adventures,
      DETAIL_LAST_SINGLE_ADVENTURE_SIZE,
      DETAIL_ADVENTURE_RANGE_STARTS,
      DETAIL_TOP_ADVENTURE_COUNT
    ),
    DETAIL_FRONT_ADVENTURE_COLUMNS
  )
  const hasAdventures = stats.adventures.length > 0
  const moves =
    stats.weekMoves !== null ? weekMoveSankey(stats.weekMoves, week.weekStart, releasedAt) : null
  const shownMoves = moves?.flows.some(({ value }) => value > 0) ? moves : null
  // 챌린지 기록의 시각은 보스를 잡은 때가 아니라 보상 상자를 연 때다.
  const hasTimes = stats.kind !== 'challenge' && hasClearTimes(stats)

  return (
    <>
      <div className={clearClasses.row}>
        {weekly.x.length > 0 && (
          <Panel name="주차별 클리어" grow={WIDE_PANEL}>
            <BarLineChart
              label="주차별 클리어"
              x={weekly.x}
              bars={weekly.bars}
              layout="stack"
              line={weekly.line}
              selectedKey={week.weekStart}
              formats={CHART_FORMATS}
              height={FIRST_ROW_CHART_HEIGHT}
            />
          </Panel>
        )}
        {fameBands.x.length > 0 && (
          <Panel name="명성 구간">
            <BarLineChart
              label="명성 구간"
              x={fameBands.x}
              bars={fameBands.bars}
              layout="overlap"
              line={fameBands.line}
              formats={CHART_FORMATS}
              height={FIRST_ROW_CHART_HEIGHT}
              initialHiddenKeys={FAME_BAND_HIDDEN_KEYS}
            />
          </Panel>
        )}
      </div>
      <div className={clearClasses.row}>
        {shownMoves !== null && (
          <Panel name="지난주 대비 이동">
            <Sankey label="지난주 대비 이동" formatValue={formatInteger} {...shownMoves} />
          </Panel>
        )}
        {moves === null && stats.weekOverWeek !== null && (
          <SplitPanel
            name="지난주 대비 이탈과 복귀"
            card={weekOverWeekCard(stats.weekOverWeek, week.weekStart, releasedAt)}
          />
        )}
      </div>
      <div className={clearClasses.row}>
        {groupRows.length > 0 && (
          <Panel name="클리어 캐릭터의 명성">
            <BoxPlotChart
              label="클리어 캐릭터의 명성"
              rows={groupRows}
              formatTick={formatInteger}
              formatValue={formatInteger}
            />
          </Panel>
        )}
        {stats.weekOverWeek !== null && <GroupScorePanel weekOverWeek={stats.weekOverWeek} />}
      </div>
      <div className={clearClasses.row}>
        {streaks.length > 0 && (
          <Panel name="연속 클리어 주 수">
            <Columns groups={[streaks]} />
          </Panel>
        )}
        {hasTimes && <ClearTimePanel times={stats} />}
      </div>
      <div className={clearClasses.row}>
        {ratios.length > 0 && (
          <Panel name="배율별 클리어">
            <RowBars bars={ratios} subgrid />
          </Panel>
        )}
      </div>
      {showsScoreBands && (
        <div className={clearClasses.row}>
          <ScoreBandPanel
            scoreBands={stats.scoreBands}
            minPopulation={stats.scoreBandMinPopulation}
          />
        </div>
      )}
      <div className={clearClasses.row}>
        {hasAdventures && (
          <Panel name="모험단 기준 클리어 횟수">
            <Columns groups={adventures} />
          </Panel>
        )}
      </div>
      <ClearJobTable key={content.id} jobs={stats.jobs} />
    </>
  )
}

function GroupScorePanel({
  weekOverWeek
}: Readonly<{ weekOverWeek: ClearWeekOverWeek }>): React.JSX.Element | null {
  const { both, returned, left, first } = weekOverWeek
  const choices = scoreKindChoices([both, returned, left, first].map(({ scores }) => scores))
  const [kind, setKind] = useChoice(choices)
  if (kind === undefined) {
    return null
  }

  const rows = weekGroupRows(weekOverWeek, ({ scores }) => scores[kind])

  return (
    <Panel
      name="클리어 캐릭터의 장비 점수"
      controls={
        choices.length > 1 && (
          <ChipGroup aria-label="점수 종류" items={choices} value={kind} onValueChange={setKind} />
        )
      }
    >
      <BoxPlotChart
        label="클리어 캐릭터의 장비 점수"
        rows={rows}
        formatTick={formatScoreTick}
        formatValue={formatInteger}
      />
    </Panel>
  )
}

function ScoreBandPanel({
  scoreBands,
  minPopulation
}: Readonly<{
  scoreBands: ClearContentStats['scoreBands']
  minPopulation: number
}>): React.JSX.Element | null {
  const choices = bandScoreKindChoices(scoreBands)
  const [kind, setKind] = useChoice(choices)
  const [metric = 'rate', setMetric] = useChoice(SCORE_BAND_METRIC_CHOICES)
  if (kind === undefined) {
    return null
  }

  const metricLabel = metric === 'count' ? '클리어 수' : '클리어율'

  return (
    <Panel
      name={`장비 점수 구간별 ${metricLabel}`}
      controls={
        <>
          <SegmentedChips>
            <ChipGroup
              aria-label="구간 값"
              items={SCORE_BAND_METRIC_CHOICES}
              value={metric}
              onValueChange={setMetric}
            />
          </SegmentedChips>
          {choices.length > 1 && (
            <SegmentedChips>
              <ChipGroup
                aria-label="점수 종류"
                items={choices}
                value={kind}
                onValueChange={setKind}
              />
            </SegmentedChips>
          )}
        </>
      }
    >
      <Columns groups={[scoreBandColumns(scoreBands[kind], minPopulation, metric)]} />
    </Panel>
  )
}

function SplitRowBar({
  row,
  hiddenKeys
}: Readonly<{ row: SplitRow; hiddenKeys: ReadonlySet<string> }>): React.JSX.Element {
  const segments = row.segments.filter(({ key }) => !hiddenKeys.has(key))
  const total = formatInteger(segments.reduce((sum, { value }) => sum + value, 0))

  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-3">
      <span className="flex flex-col">
        <span className="text-xs text-fg-subtle">{row.label}</span>
        <span className="num text-sm">{total}</span>
      </span>
      <SplitBar label={row.label} segments={segments} formatValue={formatInteger} />
    </div>
  )
}

function SplitPanel({
  name,
  card
}: Readonly<{ name: string; card: SplitCard }>): React.JSX.Element {
  const toggle = useLegendToggle(card.legend.map(({ key }) => key))

  return (
    <Panel name={name}>
      <div className="flex flex-col gap-3 p-4">
        <dl className="flex gap-6">
          {card.figures.map(({ label, value }) => (
            <Figure key={label} label={label} value={value} />
          ))}
        </dl>
        <div className="mt-auto flex flex-col gap-2">
          {card.rows.map((row) => (
            <SplitRowBar key={row.key} row={row} hiddenKeys={toggle.hiddenKeys} />
          ))}
        </div>
        <ChartLegend items={card.legend} below toggle={toggle} />
      </div>
    </Panel>
  )
}
