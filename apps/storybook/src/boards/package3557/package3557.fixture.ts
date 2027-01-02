import { formatNumber } from '@dfragon/lib/number-format'
import { AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from '#pages/blog'
import type { LineTimeAxis, TimedChartX } from '#shared/ui/chart/LineChart'

export type MarketRange = '24h' | '7d' | 'all'
export type BoardScenario = 'default' | 'earlyLaunch' | 'noListings' | 'saleEnded'

export const ROUTE_ROW_ID = 'net-gold-routes'

export type MarketItemHistory = Readonly<{
  marketId: string
  label: string
  shortLabel: string
  iconUrl: string | undefined
  rarity: string | null
  lowest: readonly (number | null)[]
  sold: readonly (number | null)[]
}>

export type RouteHistorySeries = Readonly<{
  key: 'whole' | 'split' | 'exchange'
  label: string
  color: string
  values: readonly (number | null)[]
}>

export type PackageMarketHistoryFixture = Readonly<{
  scenario: BoardScenario
  slug: string
  title: string
  lead: string
  publishedAt: string
  statusLabel: string
  statusTone: 'success' | 'neutral'
  referenceTime: string
  archived: boolean
  timestamps: readonly number[]
  items: readonly MarketItemHistory[]
  routes: readonly RouteHistorySeries[]
}>

const HOUR_MS = 3_600_000
const KST_OFFSET_MS = 9 * HOUR_MS

const AWAKENING_BASE_UTC = Date.parse('2027-01-02T19:00:00+09:00')
const FOREST_BASE_UTC = Date.parse('2026-12-31T06:00:00+09:00')

const AWAKENING_SHORT_LABELS: Readonly<Record<string, string>> = {
  'awakening-bundle': '패키지',
  'awakening-avatar': '아바타 상자',
  'awakening-title': '칭호 상자',
  'awakening-aura': '오라 상자',
  'awakening-creature': '크리쳐 상자',
  'awakening-sera': '세라 상자',
  'awakening-amplify-box': '증폭권 상자'
}

const FOREST_SHORT_LABELS: Readonly<Record<string, string>> = {
  패키지: '패키지',
  '아바타 상자': '아바타 상자',
  '칭호 상자': '칭호 상자',
  '크리쳐 상자': '크리쳐 상자',
  '오라 상자': '오라 상자',
  '세라 상자': '세라 상자',
  '실반 멜로디 카드': '멜로디 카드'
}

type ItemSeed = Readonly<{
  base: number
  trend: number
  amp: number
  phase: number
  spread: number
}>

const AWAKENING_SEEDS: Readonly<Record<string, ItemSeed>> = {
  'awakening-bundle': {
    base: 53_800_000,
    trend: 2_600_000,
    amp: 1_150_000,
    phase: 0.4,
    spread: 420_000
  },
  'awakening-avatar': {
    base: 14_200_000,
    trend: 900_000,
    amp: 480_000,
    phase: 1.1,
    spread: 190_000
  },
  'awakening-title': {
    base: 8_450_000,
    trend: -620_000,
    amp: 340_000,
    phase: 2.0,
    spread: 130_000
  },
  'awakening-aura': {
    base: 11_600_000,
    trend: 740_000,
    amp: 420_000,
    phase: 2.8,
    spread: 170_000
  },
  'awakening-creature': {
    base: 7_300_000,
    trend: -480_000,
    amp: 290_000,
    phase: 3.7,
    spread: 120_000
  },
  'awakening-sera': {
    base: 13_900_000,
    trend: 1_150_000,
    amp: 520_000,
    phase: 4.5,
    spread: 210_000
  },
  'awakening-amplify-box': {
    base: 75_400_000,
    trend: 3_900_000,
    amp: 1_750_000,
    phase: 5.3,
    spread: 680_000
  }
}

function roundToTenThousand(value: number): number {
  return Math.max(100_000, Math.round(value / 10_000) * 10_000)
}

function generateSeries(count: number, seed: ItemSeed): { lowest: number[]; sold: number[] } {
  const lowest: number[] = []
  const sold: number[] = []

  for (let i = 0; i < count; i += 1) {
    const progress = count > 1 ? i / (count - 1) : 1
    const wave =
      Math.sin(i * 0.28 + seed.phase) * seed.amp +
      Math.cos(i * 0.11 + seed.phase * 0.7) * (seed.amp * 0.55)
    const lowValue = roundToTenThousand(seed.base + seed.trend * progress + wave)
    const soldOffset =
      Math.sin(i * 0.43 + seed.phase + 0.8) * (seed.spread * 0.7) - seed.spread * 0.45
    const soldValue = roundToTenThousand(lowValue + soldOffset)

    lowest.push(lowValue)
    sold.push(soldValue)
  }

  return { lowest, sold }
}

function buildTimestamps(endUtc: number, count: number): number[] {
  const startUtc = endUtc - (count - 1) * HOUR_MS

  return Array.from({ length: count }, (_, index) => startUtc + index * HOUR_MS)
}

function buildAwakeningRoutes(items: readonly MarketItemHistory[]): readonly RouteHistorySeries[] {
  const byId = new Map(items.map((item) => [item.marketId, item]))
  const count = items[0]?.lowest.length ?? 0
  const feeRate = 0.97

  const wholeValues: (number | null)[] = []
  const splitValues: (number | null)[] = []
  const exchangeValues: (number | null)[] = []

  const bundle = byId.get('awakening-bundle')
  const avatar = byId.get('awakening-avatar')
  const title = byId.get('awakening-title')
  const aura = byId.get('awakening-aura')
  const creature = byId.get('awakening-creature')
  const sera = byId.get('awakening-sera')
  const amplify = byId.get('awakening-amplify-box')

  for (let i = 0; i < count; i += 1) {
    const bundlePrice = bundle?.lowest[i] ?? null
    wholeValues.push(bundlePrice !== null ? roundToTenThousand(bundlePrice * 10 * feeRate) : null)

    const boxPrices = [
      avatar?.lowest[i] ?? null,
      title?.lowest[i] ?? null,
      aura?.lowest[i] ?? null,
      creature?.lowest[i] ?? null,
      sera?.lowest[i] ?? null
    ]

    if (boxPrices.every((value): value is number => value !== null)) {
      const boxSum = boxPrices.reduce((sum, value) => sum + value, 0)
      splitValues.push(roundToTenThousand(boxSum * 10 * feeRate))
    } else {
      splitValues.push(null)
    }

    const amplifyPrice = amplify?.lowest[i] ?? null
    exchangeValues.push(
      amplifyPrice !== null ? roundToTenThousand(amplifyPrice * 7 * feeRate) : null
    )
  }

  return [
    {
      key: 'whole',
      label: '패키지 판매',
      color: 'var(--color-chart-1)',
      values: wholeValues
    },
    {
      key: 'split',
      label: '까서 판매',
      color: 'var(--color-chart-2)',
      values: splitValues
    },
    {
      key: 'exchange',
      label: '코인 교환',
      color: 'var(--color-chart-3)',
      values: exchangeValues
    }
  ]
}

function buildForestRoutes(items: readonly MarketItemHistory[]): readonly RouteHistorySeries[] {
  const count = items[0]?.lowest.length ?? 0
  const feeRate = 0.97
  const bundle = items[0]
  const boxes = items.slice(1, 6)
  const card = items[6]

  const wholeValues: (number | null)[] = []
  const splitValues: (number | null)[] = []
  const exchangeValues: (number | null)[] = []

  for (let i = 0; i < count; i += 1) {
    const bundlePrice = bundle?.lowest[i] ?? null
    wholeValues.push(bundlePrice !== null ? roundToTenThousand(bundlePrice * 10 * feeRate) : null)

    const boxPrices = boxes.map((item) => item.lowest[i] ?? null)

    if (boxPrices.every((value): value is number => value !== null)) {
      const boxSum = boxPrices.reduce((sum, value) => sum + value, 0)
      splitValues.push(roundToTenThousand(boxSum * 10 * feeRate))
    } else {
      splitValues.push(null)
    }

    const cardPrice = card?.lowest[i] ?? null
    exchangeValues.push(cardPrice !== null ? roundToTenThousand(cardPrice * 90 * feeRate) : null)
  }

  return [
    {
      key: 'whole',
      label: '패키지 판매',
      color: 'var(--color-chart-1)',
      values: wholeValues
    },
    {
      key: 'split',
      label: '까서 판매',
      color: 'var(--color-chart-2)',
      values: splitValues
    },
    {
      key: 'exchange',
      label: '코인 교환',
      color: 'var(--color-chart-3)',
      values: exchangeValues
    }
  ]
}

export function buildPackageMarketFixture(scenario: BoardScenario): PackageMarketHistoryFixture {
  if (scenario === 'saleEnded') {
    const count = 24 * 14
    const timestamps = buildTimestamps(FOREST_BASE_UTC, count)
    const items: MarketItemHistory[] = FOREST_BAND_PACKAGE.market.map((entry, index) => {
      const finalLowest = entry.lowest ?? 10_000_000
      const finalSold = entry.sold ?? Math.round(finalLowest * 0.98)
      const trend = index % 2 === 0 ? finalLowest * 0.06 : -finalLowest * 0.04
      const amp = finalLowest * 0.025
      const series = generateSeries(count, {
        base: finalLowest - trend,
        trend,
        amp,
        phase: index * 0.9,
        spread: finalLowest * 0.015
      })

      series.lowest[count - 1] = finalLowest
      series.sold[count - 1] = finalSold

      const shortLabel =
        Object.entries(FOREST_SHORT_LABELS).find(([key]) => entry.label.includes(key))?.[1] ??
        entry.label
      const rarity = entry.item.rarity ?? null

      return {
        marketId: entry.marketId,
        label: entry.label,
        shortLabel,
        iconUrl: entry.item.iconUrl,
        rarity,
        lowest: series.lowest,
        sold: series.sold
      }
    })

    return {
      scenario,
      slug: FOREST_BAND_PACKAGE.slug,
      title: FOREST_BAND_PACKAGE.title,
      lead: FOREST_BAND_PACKAGE.lead,
      publishedAt: FOREST_BAND_PACKAGE.publishedAt,
      statusLabel: '판매 종료',
      statusTone: 'neutral',
      referenceTime: '2026-12-31 06:00 보관',
      archived: true,
      timestamps,
      items,
      routes: buildForestRoutes(items)
    }
  }

  const count = scenario === 'earlyLaunch' ? 3 : 24 * 14
  const timestamps = buildTimestamps(AWAKENING_BASE_UTC, count)
  const items: MarketItemHistory[] = AWAKENING_2027_PACKAGE.market.map((entry) => {
    const seed = AWAKENING_SEEDS[entry.marketId] ?? {
      base: 10_000_000,
      trend: 500_000,
      amp: 300_000,
      phase: 0.5,
      spread: 150_000
    }
    const generated = generateSeries(count, seed)
    const lowest: (number | null)[] = [...generated.lowest]
    const sold: (number | null)[] = [...generated.sold]

    if (scenario === 'noListings' && entry.marketId === 'awakening-bundle') {
      // 중간 구간과 최근 4시간 매물 없음으로 최저 등록가 선 끊김, 거래가 선 유지
      for (let i = count - 18; i <= count - 14; i += 1) {
        if (i >= 0) {
          lowest[i] = null
        }
      }

      for (let i = count - 4; i < count; i += 1) {
        if (i >= 0) {
          lowest[i] = null
        }
      }
    }

    if (scenario === 'noListings' && entry.marketId === 'awakening-amplify-box') {
      for (let i = count - 3; i < count; i += 1) {
        if (i >= 0) {
          lowest[i] = null
        }
      }
    }

    const shortLabel = AWAKENING_SHORT_LABELS[entry.marketId] ?? entry.label
    const rarity = entry.item.rarity ?? null

    return {
      marketId: entry.marketId,
      label: entry.label,
      shortLabel,
      iconUrl: entry.item.iconUrl,
      rarity,
      lowest,
      sold
    }
  })

  return {
    scenario,
    slug: AWAKENING_2027_PACKAGE.slug,
    title: AWAKENING_2027_PACKAGE.title,
    lead: AWAKENING_2027_PACKAGE.lead,
    publishedAt: AWAKENING_2027_PACKAGE.publishedAt,
    statusLabel: '판매 중',
    statusTone: 'success',
    referenceTime: '2027-01-02 19:00 기준',
    archived: false,
    timestamps,
    items,
    routes: buildAwakeningRoutes(items)
  }
}

export function rangeWindowCount(range: MarketRange, total: number): number {
  if (range === '24h') {
    return Math.min(total, 25)
  }

  if (range === '7d') {
    return Math.min(total, 24 * 7 + 1)
  }

  return total
}

function kstParts(utcMs: number): { month: number; day: number; hour: number } {
  const date = new Date(utcMs + KST_OFFSET_MS)

  return {
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours()
  }
}

export function formatKstTooltipTitle(utcMs: number): string {
  const { month, day, hour } = kstParts(utcMs)
  const paddedHour = String(hour).padStart(2, '0')

  return `${formatNumber(month)}/${formatNumber(day)} ${paddedHour}:00`
}

export function buildTimeAxis(
  timestamps: readonly number[],
  range: MarketRange
): { x: readonly TimedChartX[]; timeAxis: LineTimeAxis } {
  const min = timestamps[0] ?? 0
  const max = timestamps[timestamps.length - 1] ?? min

  const x: TimedChartX[] = timestamps.map((at) => ({
    key: String(at),
    at,
    title: formatKstTooltipTitle(at),
    tick: null
  }))

  if (timestamps.length <= 1) {
    return {
      x,
      timeAxis: {
        min,
        max,
        ticks: timestamps.map((at) => ({ at, label: formatKstTooltipTitle(at) }))
      }
    }
  }

  const desiredCount = range === '24h' ? 5 : 4
  const step = Math.max(1, Math.floor((timestamps.length - 1) / (desiredCount - 1)))
  const tickIndices: number[] = []

  for (let i = 0; i < timestamps.length; i += step) {
    tickIndices.push(i)
  }

  if (tickIndices[tickIndices.length - 1] !== timestamps.length - 1) {
    const lastGap = timestamps.length - 1 - tickIndices[tickIndices.length - 1]

    if (lastGap < step * 0.5 && tickIndices.length > 1) {
      tickIndices[tickIndices.length - 1] = timestamps.length - 1
    } else {
      tickIndices.push(timestamps.length - 1)
    }
  }

  const ticks = tickIndices.map((index) => {
    const at = timestamps[index]
    const { month, day, hour } = kstParts(at)
    const label =
      range === '24h'
        ? `${String(hour).padStart(2, '0')}:00`
        : `${formatNumber(month)}/${formatNumber(day)}`

    return { at, label }
  })

  return { x, timeAxis: { min, max, ticks } }
}

export function compactGoldTick(value: number): string {
  if (value >= 100_000_000) {
    const eok = value / 100_000_000

    return `${formatNumber(eok, { maximumFractionDigits: 2 })}억`
  }

  if (value >= 10_000) {
    const man = Math.round(value / 10_000)

    return `${formatNumber(man)}만`
  }

  return formatNumber(value)
}

export function computeChange(
  values: readonly (number | null)[],
  hoursBack: number
): { diff: number; rate: number } | null {
  const latest = values[values.length - 1] ?? null
  const baseIndex = values.length - 1 - hoursBack

  if (latest === null || baseIndex < 0) {
    return null
  }

  const baseline = values[baseIndex] ?? null

  if (baseline === null || baseline === 0) {
    return null
  }

  const diff = latest - baseline
  const rate = (diff / baseline) * 100

  return { diff, rate }
}

export function sliceTail<T>(values: readonly T[], count: number): readonly T[] {
  if (values.length <= count) {
    return values
  }

  return values.slice(values.length - count)
}
