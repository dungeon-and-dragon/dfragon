import { analyzePackage, type MarketSnapshot } from '@dfragon/lib/package-analysis'
import { formatSeoulMonthDay, formatSeoulTime } from '#shared/lib/time-format'
import type {
  LineAxisTick,
  LineSeries,
  LineTimeAxis,
  TimedChartX
} from '#shared/ui/chart/LineChart'
import type { PackageHistoryValue, PackageMarketHistory } from '#pages/blog/api/package-prices'
import type { PackageBlogSpec } from './package-types'

export type MarketHistoryPeriod = '24h' | '7d' | 'all'

export const MARKET_PERIOD_ITEMS: readonly { value: MarketHistoryPeriod; label: string }[] = [
  { value: '24h', label: '24시간' },
  { value: '7d', label: '7일' },
  { value: 'all', label: '전체' }
]

export const ROUTE_SUMMARY_KEY = '__route_recovery__'

const PERIOD_SLOTS: Readonly<Record<MarketHistoryPeriod, number | null>> = {
  '24h': 25,
  '7d': 169,
  all: null
}

const ROUTE_COLORS: readonly string[] = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)'
]

export type PriceDelta = Readonly<{
  diff: number
  pct: number
}>

export type PriceRange = Readonly<{
  min: number
  max: number
  currentRatio: number | null
}>

export type ItemMarketMetrics = Readonly<{
  currentListing: number | null
  listingObserved: boolean
  currentSales: number | null
  salesObserved: boolean
  delta1h: PriceDelta | null
  delta24h: PriceDelta | null
  delta7d: PriceDelta | null
  vsSales: PriceDelta | null
  range: PriceRange | null
  sparkline: readonly (number | null)[]
  series: readonly LineSeries[]
}>

export type RouteRecoveryMetrics = Readonly<{
  bestLabel: string | null
  bestNetGold: number | null
  delta1h: PriceDelta | null
  delta24h: PriceDelta | null
  delta7d: PriceDelta | null
  range: PriceRange | null
  sparkline: readonly (number | null)[]
  series: readonly LineSeries[]
}>

function toFiniteNumber(value: PackageHistoryValue | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  return null
}

function computeDelta(current: number | null, previous: number | null): PriceDelta | null {
  if (current === null || previous === null || previous <= 0) {
    return null
  }

  const diff = current - previous
  const pct = (diff / previous) * 100

  return { diff, pct }
}

export type SnapshotObservation = Readonly<{
  value: number | null
  observed: boolean
  checkedAt?: string
}>

type ResolvedObservation = Readonly<{
  value: number | null
  observed: boolean
  anchorIndex: number
}>

function parseTimestamp(iso: string | undefined): number | null {
  if (!iso) {
    return null
  }

  const ms = Date.parse(iso)

  if (Number.isFinite(ms)) {
    return ms
  }

  return null
}

function resolveCurrentObservation(
  raw: readonly PackageHistoryValue[] | undefined,
  scheduledAt: readonly string[] | undefined,
  snapshot: SnapshotObservation
): ResolvedObservation {
  let historyValue: number | null = null
  let historyObserved = false
  let historyIndex = -1
  let historySlotMs: number | null = null

  if (raw && raw.length > 0) {
    for (let index = raw.length - 1; index >= 0; index--) {
      const entry = raw[index]

      if (entry === 'missing') {
        continue
      }

      if (entry === null) {
        historyValue = null
        historyObserved = true
        historyIndex = index
        historySlotMs = parseTimestamp(scheduledAt?.[index])
        break
      }

      if (Number.isFinite(entry)) {
        historyValue = entry
        historyObserved = true
        historyIndex = index
        historySlotMs = parseTimestamp(scheduledAt?.[index])
        break
      }
    }
  }

  const snapshotMs = parseTimestamp(snapshot.checkedAt)

  if (snapshot.observed) {
    const historyIsNewer =
      historyObserved && historySlotMs !== null && snapshotMs !== null && historySlotMs > snapshotMs

    if (!historyIsNewer) {
      const fallbackAnchor = raw && raw.length > 0 ? raw.length - 1 : -1
      const anchorIndex = historyIndex >= 0 ? historyIndex : fallbackAnchor

      return {
        value: snapshot.value,
        observed: true,
        anchorIndex
      }
    }
  }

  if (historyObserved) {
    return {
      value: historyValue,
      observed: true,
      anchorIndex: historyIndex
    }
  }

  return {
    value: null,
    observed: false,
    anchorIndex: -1
  }
}

function deltaAtOffset(
  values: readonly (number | null)[],
  hoursAgo: number,
  current: number | null,
  fromIndex = values.length - 1
): PriceDelta | null {
  const targetIndex = fromIndex - hoursAgo

  if (fromIndex < 0 || targetIndex < 0) {
    return null
  }

  return computeDelta(current, values[targetIndex])
}

function computeRange(
  values: readonly (number | null)[],
  current: number | null
): PriceRange | null {
  let min = Infinity
  let max = -Infinity

  for (const value of values) {
    if (value === null) {
      continue
    }

    if (value < min) {
      min = value
    }

    if (value > max) {
      max = value
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return null
  }

  if (current === null) {
    return { min, max, currentRatio: null }
  }

  const span = max - min
  const currentRatio = span > 0 ? Math.max(0, Math.min(1, (current - min) / span)) : 0.5

  return { min, max, currentRatio }
}

export function sliceWindowStart(totalSlots: number, period: MarketHistoryPeriod): number {
  const limit = PERIOD_SLOTS[period]

  if (limit === null || totalSlots <= limit) {
    return 0
  }

  return totalSlots - limit
}

export function buildHistoryAxis(
  scheduledAt: readonly string[],
  period: MarketHistoryPeriod
): { x: readonly TimedChartX[]; timeAxis: LineTimeAxis | undefined } {
  const start = sliceWindowStart(scheduledAt.length, period)
  const slice = scheduledAt.slice(start)

  if (slice.length === 0) {
    return { x: [], timeAxis: undefined }
  }

  const x: TimedChartX[] = slice.map((iso) => {
    const at = Date.parse(iso)
    const tick = period === '24h' ? formatSeoulTime(at) : formatSeoulMonthDay(at)
    const title = `${formatSeoulMonthDay(at)} ${formatSeoulTime(at)}`

    return {
      key: iso,
      at,
      title,
      tick
    }
  })

  const min = x[0].at
  const max = x[x.length - 1].at
  const tickCount = Math.min(5, x.length)
  const ticks: LineAxisTick[] = []

  if (tickCount === 1 || min === max) {
    ticks.push({ at: x[0].at, label: x[0].tick ?? x[0].title })
  } else {
    const seen = new Set<number>()

    for (let index = 0; index < tickCount; index++) {
      const target = Math.round((index * (x.length - 1)) / (tickCount - 1))

      if (seen.has(target)) {
        continue
      }

      seen.add(target)
      const point = x[target]
      ticks.push({
        at: point.at,
        label: point.tick ?? point.title
      })
    }
  }

  return {
    x,
    timeAxis: { min, max, ticks }
  }
}

export function buildItemMarketMetrics(
  history: PackageMarketHistory | undefined,
  marketId: string,
  snapshotListing: SnapshotObservation,
  snapshotSales: SnapshotObservation,
  period: MarketHistoryPeriod
): ItemMarketMetrics {
  const raw = history?.items[marketId]
  const rawListing = raw?.listing ?? []
  const rawSales = raw?.sales ?? []
  const allListings = rawListing.map(toFiniteNumber)
  const allSales = rawSales.map(toFiniteNumber)
  const start = sliceWindowStart(allListings.length, period)
  const periodListings = allListings.slice(start)
  const periodSales = allSales.slice(start)

  const resolvedListing = resolveCurrentObservation(
    rawListing,
    history?.scheduledAt,
    snapshotListing
  )
  const resolvedSales = resolveCurrentObservation(rawSales, history?.scheduledAt, snapshotSales)
  const currentListing = resolvedListing.value
  const currentSales = resolvedSales.value

  const series: LineSeries[] = [
    {
      key: 'listing',
      name: '최저 등록가',
      color: 'var(--color-chart-1)',
      values: periodListings
    },
    {
      key: 'sales',
      name: '최근 거래가',
      color: 'var(--color-chart-base)',
      faded: true,
      values: periodSales
    }
  ]

  return {
    currentListing,
    listingObserved: resolvedListing.observed,
    currentSales,
    salesObserved: resolvedSales.observed,
    delta1h: deltaAtOffset(allListings, 1, currentListing, resolvedListing.anchorIndex),
    delta24h: deltaAtOffset(allListings, 24, currentListing, resolvedListing.anchorIndex),
    delta7d: deltaAtOffset(allListings, 168, currentListing, resolvedListing.anchorIndex),
    vsSales: computeDelta(currentListing, currentSales),
    range: computeRange(periodListings, currentListing),
    sparkline: periodListings,
    series
  }
}

export function buildRouteRecoveryMetrics(
  spec: PackageBlogSpec,
  history: PackageMarketHistory | undefined,
  period: MarketHistoryPeriod
): RouteRecoveryMetrics {
  const slots = history?.scheduledAt ?? []
  const definition = spec.definition
  const scenarios = spec.routes
    .filter((route) => route.actions !== undefined)
    .map((route) => ({ id: route.value, actions: route.actions ?? [] }))

  if (!definition || scenarios.length === 0 || slots.length === 0) {
    return {
      bestLabel: null,
      bestNetGold: null,
      delta1h: null,
      delta24h: null,
      delta7d: null,
      range: null,
      sparkline: [],
      series: []
    }
  }

  const routeValues = new Map<string, (number | null)[]>()

  for (const route of spec.routes) {
    routeValues.set(route.value, [])
  }

  const bestAll: (number | null)[] = []
  let bestLabel: string | null = null

  for (let slotIndex = 0; slotIndex < slots.length; slotIndex++) {
    const prices: Record<string, MarketSnapshot['prices'][string]> = {}

    for (const item of spec.market) {
      const series = history?.items[item.marketId]
      prices[item.marketId] = {
        lowestListingGold: toFiniteNumber(series?.listing[slotIndex]),
        recentSaleGold: toFiniteNumber(series?.sales[slotIndex])
      }
    }

    const result = analyzePackage(
      definition,
      { fetchedAt: slots[slotIndex], prices },
      {
        discountBps: 0,
        auctionFeeBps: Math.round(spec.fee * 100),
        wonPerMillionGold: spec.rate,
        purchases: spec.purchaseCount,
        scenarios
      }
    )

    let slotBestGold: number | null = null
    let slotBestRouteId: string | null = null

    for (const scenario of result.scenarios) {
      const netGold = scenario.rounds.at(-1)?.listing.netGold ?? null
      routeValues.get(scenario.id)?.push(netGold)

      if (netGold !== null && (slotBestGold === null || netGold > slotBestGold)) {
        slotBestGold = netGold
        slotBestRouteId = scenario.id
      }
    }

    bestAll.push(slotBestGold)

    if (slotIndex === slots.length - 1 && slotBestRouteId !== null) {
      bestLabel = spec.routes.find((route) => route.value === slotBestRouteId)?.label ?? null
    }
  }

  const start = sliceWindowStart(slots.length, period)
  const bestPeriod = bestAll.slice(start)
  const bestNetGold = bestAll.at(-1) ?? null

  const series: LineSeries[] = spec.routes.map((route, index) => ({
    key: route.value,
    name: route.label,
    color: ROUTE_COLORS[index % ROUTE_COLORS.length],
    values: (routeValues.get(route.value) ?? []).slice(start)
  }))

  return {
    bestLabel,
    bestNetGold,
    delta1h: deltaAtOffset(bestAll, 1, bestNetGold),
    delta24h: deltaAtOffset(bestAll, 24, bestNetGold),
    delta7d: deltaAtOffset(bestAll, 168, bestNetGold),
    range: computeRange(bestPeriod, bestNetGold),
    sparkline: bestPeriod,
    series
  }
}
