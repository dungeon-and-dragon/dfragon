import { displayJobName } from '#entities/character'
import type { BoxPlotRow } from '#shared/ui/chart/BoxPlot'
import type { ColumnBar } from '#shared/ui/chart/Columns'
import type { LineSeries } from '#shared/ui/chart/LineChart'
import type { ChartX } from '#shared/ui/chart/plot-layout'
import { formatPoints, pointChangeOf, type Trend } from '#shared/lib/point-change'
import {
  type ClearAdventureSize,
  type ClearContent,
  type ClearOverview,
  type ClearOverviewContent,
  type ClearOverviewJob,
  type ClearFameDistribution,
  type ClearTimes,
  type ClearWeek,
  isAwakenedJob,
  shareText
} from '#entities/ranking'
import { addDays } from './clear-weeks'
import { type JobMetric, jobStatsOf } from './clear-scores'
import {
  type ClearStage,
  contentLabelOf,
  type GroupedContent,
  groupsOf,
  KIND_LABELS,
  legendRankOf,
  orderedContents,
  placeOf
} from './clear-groups'

const percent = new Intl.NumberFormat('ko-KR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})
const integer = new Intl.NumberFormat('ko-KR')

export function rateOf({ cleared, population }: ClearWeek): number | null {
  if (population <= 0) {
    return null
  }

  return cleared / population
}

export function weekOf(content: ClearContent, weekStart: string): ClearWeek | undefined {
  return content.weeks.find((week) => week.weekStart === weekStart)
}

export type OverviewWeek = Readonly<{ weekStart: string; closed: boolean }>

// 개요는 마감한 주만 집계해, 실시간 집계 컨텐츠의 진행 중인 주는 고를 주에서 뺀다.
// 첫 레이드 전 베누스만 있던 주는 개요에 보일 레이드 집계가 없어 고를 주에서 뺀다.
export function overviewWeeks(contents: readonly ClearContent[]): OverviewWeek[] {
  const raidWeeks = new Set(
    contents
      .filter(({ kind }) => kind !== 'legion')
      .flatMap((content) => content.weeks)
      .filter(({ closed }) => closed)
      .map(({ weekStart }) => weekStart)
  )

  return [...raidWeeks]
    .map((weekStart) => ({ weekStart, closed: true }))
    .toSorted((left, right) => left.weekStart.localeCompare(right.weekStart))
}

export function findOverviewWeek(
  weeks: readonly OverviewWeek[],
  weekStart: string | undefined
): OverviewWeek | undefined {
  const chosen = weeks.find((week) => week.weekStart === weekStart)
  if (chosen !== undefined) {
    return chosen
  }

  return weeks.at(-1)
}

export function weekRangeText(weekStart: string): string {
  const weekEnd = addDays(weekStart, 6)

  return `${weekStart.slice(5)} ~ ${weekEnd.slice(5)}`
}

export type WeekSummary = Readonly<{
  minFame: number | null
  population: number
  adventurePopulation: number | null
}>

// 컨텐츠마다 입장 명성으로 분모를 거르므로, 그 주에 가장 넓은 분모를 화면 전체의 기준으로 보인다.
export function weekSummaryOf(
  contents: readonly ClearContent[],
  weekStart: string
): WeekSummary | undefined {
  const weeks = contents.flatMap((content) => weekOf(content, weekStart) ?? [])
  const widest = weeks.reduce<ClearWeek | undefined>(
    (best, week) => (best === undefined || week.population > best.population ? week : best),
    undefined
  )
  if (widest === undefined) {
    return undefined
  }

  const { minFame, population, adventurePopulation } = widest

  return { minFame, population, adventurePopulation }
}

const TREND_MARKS: Readonly<Record<Trend, string>> = { up: '▲ ', down: '▼ ', flat: '' }

export type CardStage = Readonly<{
  contentId: string
  stage: ClearStage | null
  rate: string
  change: Readonly<{ text: string; trend: Trend }> | null
  cleared: string
}>

export type ContentCard = Readonly<{
  key: string
  kind: string
  name: string
  caption: string | null
  backgroundId: string
  stages: readonly CardStage[]
}>

export function weekChangeOf(
  content: ClearContent,
  weekStart: string,
  rate: number
): CardStage['change'] {
  const previous = weekOf(content, addDays(weekStart, -7))
  const previousRate = previous !== undefined ? rateOf(previous) : null
  if (previousRate === null) {
    return null
  }

  const roundedPoints = Math.round((rate - previousRate) * 1000) / 10
  const { points, trend } = pointChangeOf(roundedPoints)
  const pointsText = formatPoints(points)
  const text = `${TREND_MARKS[trend]}${pointsText}`

  return { text, trend }
}

// 컨텐츠 상세는 고른 주가 없는 컨텐츠도 카드로 넘어갈 수 있게 그 컨텐츠의 마지막 마감 주를 보인다.
export function weekOrLatestClosed(
  content: ClearContent,
  weekStart: string
): ClearWeek | undefined {
  const found = weekOf(content, weekStart)
  if (found !== undefined) {
    return found
  }

  return content.weeks.findLast(({ closed }) => closed)
}

export function closedWeekOf(content: ClearContent): ClearWeek | undefined {
  const { closed } = placeOf(content).group
  if (closed === undefined) {
    return undefined
  }

  return content.weeks.findLast(({ weekStart }) => weekStart <= closed.lastWeekStart)
}

function closedCardWeekOf(content: ClearContent, weekStart: string): ClearWeek | undefined {
  const first = content.weeks[0]
  if (first === undefined || weekStart < first.weekStart) {
    return undefined
  }

  return closedWeekOf(content)
}

// 끝난 컨텐츠는 출시 뒤의 주를 고르면 마지막 주의 값으로 고정하고 지난주 대비 증감을 적지 않는다. 출시 전 주에는 카드를 두지 않는다.
export function contentCards(
  contents: readonly ClearContent[],
  weekStart: string,
  pickWeek: (content: ClearContent, weekStart: string) => ClearWeek | undefined = weekOf
): ContentCard[] {
  return groupsOf(contents).flatMap((group) => {
    const stages = group.flatMap(({ content, place }) => {
      const closed = place.group.closed !== undefined
      const week = closed ? closedCardWeekOf(content, weekStart) : pickWeek(content, weekStart)

      const rate = week !== undefined ? rateOf(week) : null

      if (week === undefined || rate === null) {
        return []
      }

      const rateText = percent.format(rate)
      const change = closed ? null : weekChangeOf(content, week.weekStart, rate)
      const cleared = integer.format(week.cleared)

      return [{ contentId: content.id, stage: place.stage, rate: rateText, change, cleared }]
    })
    const first = group[0]
    if (first === undefined || stages.length === 0) {
      return []
    }

    const caption = first.place.group.caption ?? null

    return [
      {
        key: first.place.group.key,
        kind: KIND_LABELS[first.content.kind],
        name: first.place.group.name,
        caption,
        backgroundId: first.content.id,
        stages
      }
    ]
  })
}

const AXIS_STEP = 4

function axisTickOf(count: number): (weekStart: string, index: number) => string | null {
  return (weekStart, index) => {
    if ((count - 1 - index) % AXIS_STEP !== 0) {
      return null
    }

    return weekStart.slice(5)
  }
}

export type RateChart = Readonly<{ x: ChartX[]; series: LineSeries[] }>

// 챌린지는 누적 클리어라 주간 클리어율 선에 넣지 않는다.
export function clearRateChart(
  contents: readonly ClearContent[],
  weeks: readonly OverviewWeek[],
  weekStart: string
): RateChart {
  const shown = weeks.filter((week) => week.weekStart <= weekStart).map((week) => week.weekStart)
  const tickOf = axisTickOf(shown.length)
  const x = shown.map((start, index) => {
    const title = weekRangeText(start)
    const tick = tickOf(start, index)

    return { key: start, title, tick }
  })

  const rankOf = (group: readonly GroupedContent[]) => {
    const first = group[0]
    if (first === undefined) {
      return Number.POSITIVE_INFINITY
    }

    return legendRankOf(first.place.group)
  }

  const series = groupsOf(contents)
    .toSorted((left, right) => rankOf(left) - rankOf(right))
    .flatMap((group) =>
      group.flatMap(({ content, place }) => {
        if (content.kind === 'challenge') {
          return []
        }

        const values = shown.map((start) => {
          const week = weekOf(content, start)
          if (week === undefined) {
            return null
          }

          const rate = rateOf(week)
          if (rate === null) {
            return null
          }

          return rate * 100
        })
        const name = contentLabelOf(content)
        const faded = place.stage === '일반'

        return [{ key: content.id, name, color: place.group.color, faded, values }]
      })
    )

  return { x, series }
}

export function hasRateValues(contents: readonly ClearContent[]): boolean {
  return contents.some(({ kind, weeks }) => kind !== 'challenge' && weeks.length > 0)
}

export function distributionRows(
  overview: ClearOverview,
  contents: readonly ClearContent[],
  pick: (content: ClearOverviewContent) => ClearFameDistribution | null
): BoxPlotRow[] {
  return overview.contents
    .flatMap((overviewContent) => {
      const { id } = overviewContent
      const content = contents.find((candidate) => candidate.id === id)
      const stats = pick(overviewContent)
      if (content === undefined || stats === null) {
        return []
      }

      const { group, stage } = placeOf(content)
      const sub = stage ?? undefined
      const faded = stage === '일반'

      return [{ key: id, name: group.shortName, sub, color: group.color, faded, stats }]
    })
    .toSorted((left, right) => right.stats.median - left.stats.median)
}

export type BaseContentOption = Readonly<{ id: string; label: string }>

export function baseContentOptions(
  overview: ClearOverview,
  contents: readonly ClearContent[]
): BaseContentOption[] {
  const ids = new Set(overview.contents.map(({ id }) => id))

  return orderedContents(contents)
    .filter(({ id }) => ids.has(id))
    .map((content) => {
      const label = contentLabelOf(content)

      return { id: content.id, label }
    })
}

export function defaultBaseContentId(
  options: readonly BaseContentOption[],
  contents: readonly ClearContent[]
): string | undefined {
  const raid = options.find(
    ({ id }) => contents.find((content) => content.id === id)?.kind === 'raid'
  )
  if (raid !== undefined) {
    return raid.id
  }

  return options[0]?.id
}

const JOB_RANK_SIZE = 8
const UNKNOWN_JOB_NAME = '알 수 없음'

export type JobRanks = Readonly<{ high: BoxPlotRow[]; low: BoxPlotRow[] }>

function jobRowOf(job: ClearOverviewJob, rate: number, metric: JobMetric): BoxPlotRow {
  const stats = jobStatsOf(job, metric)
  const name = displayJobName(job) ?? UNKNOWN_JOB_NAME
  const value = percent.format(rate)

  return {
    key: `${job.jobId}/${job.jobGrowId}`,
    name,
    color: 'var(--color-chart-1)',
    stats,
    value
  }
}

// 명성과 장비 점수를 바꿔도 순위 목록이 같도록 명성 분포가 있는 전직으로 순위를 정한다.
export function jobRanks(jobs: readonly ClearOverviewJob[], metric: JobMetric): JobRanks {
  const rows = jobs
    .filter(isAwakenedJob)
    .flatMap((job) => {
      if (job.population === 0 || job.fame === null) {
        return []
      }

      const rate = job.cleared / job.population
      const row = jobRowOf(job, rate, metric)

      return [{ row, rate }]
    })
    .toSorted((left, right) => right.rate - left.rate)
    .map(({ row }) => row)
  const high = rows.slice(0, JOB_RANK_SIZE)
  const low = rows.slice(JOB_RANK_SIZE).toReversed().slice(0, JOB_RANK_SIZE)

  return { high, low }
}

const WEEKDAY_NAMES: Readonly<Record<number, string>> = {
  1: '월',
  2: '화',
  3: '수',
  4: '목',
  5: '금',
  6: '토',
  7: '일'
}

const HOUR_TICK_STEP = 6

export function columnsOf(
  counts: readonly { key: string; label: string | null; range: string; cleared: number }[]
): ColumnBar[] {
  const max = Math.max(0, ...counts.map(({ cleared }) => cleared))
  const total = counts.reduce((sum, { cleared }) => sum + cleared, 0)

  return counts.map(({ key, label, range, cleared }) => {
    const share = shareText(cleared, total)
    const ratio = max > 0 ? cleared / max : 0

    return { key, label, range, count: cleared, share, ratio }
  })
}

export function weekdayColumns({ weekdays }: ClearTimes): ColumnBar[] {
  return columnsOf(
    weekdays.map(({ weekday, cleared }) => {
      const key = String(weekday)
      const name = WEEKDAY_NAMES[weekday] ?? key

      return { key, label: name, range: `${name}요일`, cleared }
    })
  )
}

export function hourColumns({ hours }: ClearTimes): ColumnBar[] {
  return columnsOf(
    hours.map(({ hour, cleared }) => {
      const key = String(hour)
      const label = hour % HOUR_TICK_STEP === 0 ? `${hour}시` : null

      return { key, label, range: `${hour}시`, cleared }
    })
  )
}

export function hasClearTimes({ weekdays }: ClearTimes): boolean {
  return weekdays.some(({ cleared }) => cleared > 0)
}

function scaledToMax(columns: readonly ColumnBar[]): ColumnBar[] {
  const max = Math.max(0, ...columns.map(({ count }) => count))

  return columns.map((column) => {
    const ratio = max > 0 ? column.count / max : 0

    return { ...column, ratio }
  })
}

// 적은 인원 모험단이 대부분이라 한 높이에 두면 뒤 칸이 보이지 않아, 앞뒤 묶음을 나눠 각 묶음의 가장 큰 칸에 높이를 맞춘다.
export function splitAdventureColumns(
  columns: readonly ColumnBar[],
  frontCount: number
): ColumnBar[][] {
  const front = scaledToMax(columns.slice(0, frontCount))
  const back = scaledToMax(columns.slice(frontCount))

  return [front, back]
}

// 마지막 칸은 그 인원 이상을 모두 센다.
export function adventureColumns(
  adventures: readonly ClearAdventureSize[],
  singleUntil: number,
  rangeStarts: readonly number[],
  topCount = 0
): ColumnBar[] {
  const singles = Array.from({ length: singleUntil }, (_, index) => index + 1)
  const starts = [...singles, ...rangeStarts]
  const top = topAdventureSizes(adventures, topCount)
  const rest = adventures.map(({ characters, adventures: count }) => {
    const taken = top.find((size) => size.characters === characters)?.adventures ?? 0
    const remaining = count - taken

    return { characters, adventures: remaining }
  })
  const topCounts = top.map(({ characters, adventures: cleared }) => {
    const key = `top-${characters}`
    const label = String(characters)
    const range = `${characters}명`

    return { key, label, range, cleared }
  })

  const ranges = starts.map((from, index) => {
    const next = starts[index + 1]
    const to = next !== undefined ? next - 1 : undefined
    const cleared = rest
      .filter(({ characters }) => characters >= from && (to === undefined || characters <= to))
      .reduce((sum, { adventures: count }) => sum + count, 0)
    const key = String(from)

    if (to === undefined) {
      const label = `${from}+`
      const range = `${from}명 이상`

      return { key, label, range, cleared }
    }

    if (to === from) {
      const range = `${from}명`

      return { key, label: key, range, cleared }
    }

    const label = `${from}~${to}`
    const range = `${from}~${to}명`

    return { key, label, range, cleared }
  })

  // 상위 모험단을 빼면 그 뒤 구간이 비므로, 빈 구간을 상위 막대 앞에 남기지 않는다.
  const shownRanges = top.length > 0 ? withoutTrailingEmpty(ranges) : ranges

  return columnsOf([...shownRanges, ...topCounts])
}

function withoutTrailingEmpty<T extends { cleared: number }>(counts: readonly T[]): T[] {
  const lastFilled = counts.findLastIndex(({ cleared }) => cleared > 0)

  return counts.slice(0, lastFilled + 1)
}

// 클리어 수가 적은 쪽부터 두어 칸이 인원 순으로 이어지게 한다.
function topAdventureSizes(
  adventures: readonly ClearAdventureSize[],
  count: number
): ClearAdventureSize[] {
  const sizes: ClearAdventureSize[] = []
  let left = count

  for (const { characters, adventures: size } of [...adventures].sort(
    (a, b) => b.characters - a.characters
  )) {
    if (left === 0) {
      break
    }

    const taken = Math.min(size, left)
    sizes.unshift({ characters, adventures: taken })
    left -= taken
  }

  return sizes
}
