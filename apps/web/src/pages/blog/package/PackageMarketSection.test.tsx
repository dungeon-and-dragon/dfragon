// @vitest-environment jsdom
import { analyzePackage, AWAKENING, PACKAGE_INTERVAL_MS } from '@dfragon/lib/package-analysis'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { PackageHistoryValue, PackageMarketHistory } from '#pages/blog/api/package-prices'
import { PackageCalculator } from './PackageCalculator'
import { buildItemMarketMetrics, buildRouteRecoveryMetrics } from './market-history'
import { AWAKENING_2027_PACKAGE } from './packages-data'
import { applyPackageQuotes, nextPackageMarketRefetchMs } from './usePackageMarket'

beforeEach(() => localStorage.clear())

function buildHistory(slotCount: number, ended = false): PackageMarketHistory {
  const startMs = Date.parse('2027-01-01T00:00:00.000Z')
  const scheduledAt = Array.from({ length: slotCount }, (_, index) =>
    new Date(startMs + index * PACKAGE_INTERVAL_MS).toISOString()
  )
  const items: Record<string, { listing: PackageHistoryValue[]; sales: PackageHistoryValue[] }> = {}

  for (const id of Object.keys(AWAKENING.items)) {
    const base = id === 'awakening-bundle' ? 30_000_000 : 5_000_000
    items[id] = {
      listing: scheduledAt.map((_, index) => base + index * 100_000),
      sales: scheduledAt.map((_, index) => base - 200_000 + index * 80_000)
    }
  }

  const observedFrom = scheduledAt[0] ?? null

  return {
    slug: AWAKENING.slug,
    revision: AWAKENING.revision,
    observedFrom,
    ended,
    scheduledAt,
    items
  }
}

function buildSpecFromHistory(
  history?: PackageMarketHistory,
  ended = false,
  snapshotOverrides?: Record<string, { listing?: number | null; checkedAt?: string }>
) {
  const defaultCheckedAt = history?.scheduledAt.at(-1) ?? '2027-01-01T00:00:05.000Z'
  const quotes = Object.keys(AWAKENING.items).flatMap((marketId) => {
    const override = snapshotOverrides?.[marketId]
    const latestListing = history?.items[marketId]?.listing.at(-1)
    const latestSales = history?.items[marketId]?.sales.at(-1)
    const checkedAt = override?.checkedAt ?? defaultCheckedAt

    const result: {
      marketId: string
      kind: 'listing' | 'sales'
      gold: number | null
      checkedAt: string
    }[] = []

    if (override && 'listing' in override) {
      result.push({
        marketId,
        kind: 'listing',
        gold: override.listing ?? null,
        checkedAt
      })
    } else if (latestListing !== undefined && latestListing !== 'missing') {
      result.push({
        marketId,
        kind: 'listing',
        gold: latestListing,
        checkedAt
      })
    }

    if (latestSales !== undefined && latestSales !== 'missing') {
      result.push({
        marketId,
        kind: 'sales',
        gold: latestSales,
        checkedAt
      })
    }

    return result
  })

  return applyPackageQuotes(quotes, ended, AWAKENING_2027_PACKAGE.rate, history)
}

async function renderMarket(
  mobile: boolean,
  history?: PackageMarketHistory,
  ended = false,
  snapshotOverrides?: Record<string, { listing?: number | null; checkedAt?: string }>
) {
  let isMobile = mobile
  const listeners = new Set<() => void>()
  const matchMedia = window.matchMedia.bind(window)
  const media = vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    const base = matchMedia(query)
    Object.defineProperty(base, 'matches', {
      configurable: true,
      get: () => query === '(width < 768px)' && isMobile
    })
    Object.assign(base, {
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener)
    })

    return base
  })
  onTestFinished(() => media.mockRestore())

  const spec = buildSpecFromHistory(history, ended, snapshotOverrides)

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
  })

  async function renderSpec(nextSpec = spec) {
    await act(async () => {
      root.render(
        <PackageCalculator initialSpec={nextSpec}>
          {(sections) => sections.map(({ id, body }) => <section key={id}>{body}</section>)}
        </PackageCalculator>
      )
    })
  }

  async function setViewportMobile(nextMobile: boolean) {
    isMobile = nextMobile
    await act(async () => {
      for (const listener of listeners) {
        listener()
      }
    })
  }

  await renderSpec(spec)

  return { container, spec, renderSpec, setViewportMobile }
}

async function clickButton(parent: ParentNode, label: string) {
  const button = [...parent.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label
  )

  if (!button) {
    throw new Error(`${label} 버튼이 없습니다.`)
  }

  await act(async () => button.click())
}

function findRowButton(parent: ParentNode, rowKey: string): HTMLButtonElement {
  const button = parent.querySelector<HTMLButtonElement>(`button[data-row-key="${rowKey}"]`)

  if (!button) {
    throw new Error(`${rowKey} 행 버튼이 없습니다.`)
  }

  return button
}

it('PC에서 마우스 호버로 우측 고정 차트를 열고 입력 포커스, Esc, 클릭 고정으로 제어한다', async () => {
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })

  const { container } = await renderMarket(false, buildHistory(30))

  // 기본 모드는 판매 희망가이며 차트 패널은 초기에는 닫혀 있다.
  const input = container.querySelector<HTMLInputElement>(
    'input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]'
  )
  expect(input).not.toBeNull()
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()

  // 마우스 호버 후 120ms 지연 뒤 우측 고정 패널이 열린다.
  const bundleButton = findRowButton(container, 'awakening-bundle')
  await act(async () => {
    bundleButton.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()

  await act(async () => {
    vi.advanceTimersByTime(120)
  })
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain(
    '2027 각성의 서 패키지'
  )
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).not.toContain('고정됨')

  // 열린 상태에서 다른 행으로 호버하면 지연 없이 즉시 교체된다.
  const titleButton = findRowButton(container, 'awakening-title')
  await act(async () => {
    titleButton.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain(
    '2027 각성의 서 칭호 상자'
  )

  // 희망가 입력에 포커스하면 미고정 패널이 즉시 닫힌다.
  await act(async () => {
    input?.focus()
  })
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()

  // 클릭 시 고정됨 상태로 열리고 Esc로 닫힌다.
  await clickButton(container, '2027 각성의 서 패키지')
  const dock = container.querySelector('.pkg27-market-fixed-dock')
  expect(dock?.textContent).toContain('고정됨')
  expect(dock?.textContent).toContain('최근 거래가 대비')

  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()

  // 시세 보기로 전환해 10개 순회수 골드 3경로 비교와 닫기 버튼을 확인한다.
  await clickButton(container, '시세 보기')
  await clickButton(container, '10개 순회수 골드')
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain(
    '10개 순회수 골드'
  )
  expect(container.querySelector('.pkg27-market-facts')?.textContent).toContain('최고 회수 경로')
  await clickButton(container, '닫기')
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()
})

it('판매 희망가와 시세 보기 모드 전환 시 입력한 희망가와 계산 결과를 보존하고 판매 종료 시 보관 시세로 전환한다', async () => {
  const history = buildHistory(26)
  const { container, renderSpec } = await renderMarket(false, history)

  const input = container.querySelector<HTMLInputElement>(
    'input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]'
  )!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, '50000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  const kpiWithManual = container.querySelector('.pkg27-kpi-grid')?.textContent
  expect(kpiWithManual).toContain('실결제액356,000원')

  await clickButton(container, '시세 보기')
  expect(container.textContent).toContain('판매 희망가 (1)')
  await clickButton(container, '2027 각성의 서 칭호 상자')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toBe(kpiWithManual)

  await clickButton(container, '판매 희망가 (1)')
  const restored = container.querySelector<HTMLInputElement>(
    'input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]'
  )!
  expect(restored.value).toBe('50,000,000')

  // 판매 희망가 모드에서 판매 종료로 바뀌면 보관 시세 비교표로 즉시 전환되고 저장된 희망가는 계산에서 제외된다.
  await renderSpec(buildSpecFromHistory(history, true))
  expect(container.querySelector('.pkg27-market-toolbar')?.textContent).toContain('보관 시세')
  expect(container.querySelector('input[aria-label*="판매 희망가"]')).toBeNull()
  expect(container.textContent).toContain('10개 순회수 골드')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).not.toBe(kpiWithManual)
})

it('최신 스냅샷이 정시 이력보다 새로우면 스냅샷 가격을 우선 표시하고 매물 없음과 미확인을 구분한다', async () => {
  const history = buildHistory(3, true)
  history.items['awakening-bundle'].listing = [30_000_000, 'missing', null]
  history.items['awakening-avatar'].listing = [5_100_000, 5_200_000, 'missing']
  history.items['awakening-title'].listing = ['missing', 'missing', 'missing']
  history.items['awakening-aura'].listing = [5_000_000, 5_100_000, 5_200_000]

  const { container } = await renderMarket(false, history, true, {
    'awakening-aura': {
      listing: 6_400_000,
      checkedAt: '2027-01-01T02:25:00.000Z'
    }
  })

  const bundleRow = findRowButton(container, 'awakening-bundle').closest('tr')
  const avatarRow = findRowButton(container, 'awakening-avatar').closest('tr')
  const titleRow = findRowButton(container, 'awakening-title').closest('tr')
  const auraRow = findRowButton(container, 'awakening-aura').closest('tr')

  // 실제 null 관측은 매물 없음, 전 슬롯 missing이고 스냅샷도 없으면 미확인으로 구분한다.
  expect(bundleRow?.textContent).toContain('매물 없음')
  expect(avatarRow?.textContent).toContain('520만')
  expect(avatarRow?.textContent).toContain(MISSING_VALUE)
  expect(titleRow?.textContent).toContain('미확인')
  expect(titleRow?.textContent).not.toContain('매물 없음')
  // 정시 이력(02:00 520만)보다 늦은 수동 스냅샷(02:25 640만)이 표와 패널 헤더에 반영된다.
  expect(auraRow?.textContent).toContain('640만')

  await clickButton(container, '2027 각성의 서 오라 상자')
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain('640만')

  // 스냅샷이 03:05로 먼저 도착해도 1시간 등락률은 02:00 슬롯(520만)과 비교한다.
  const aheadMetrics = buildItemMarketMetrics(
    history,
    'awakening-aura',
    { value: 5_720_000, observed: true, checkedAt: '2027-01-01T03:05:00.000Z' },
    { value: null, observed: true, checkedAt: '2027-01-01T03:05:00.000Z' },
    '24h'
  )
  expect(aheadMetrics.delta1h?.diff).toBe(520_000)
  expect(aheadMetrics.delta1h?.pct).toBeCloseTo(10, 5)
  expect(aheadMetrics.currentSales).toBeNull()

  // 스냅샷 조회가 비어 있고 이력만 도착한 경우에도 계산기용 spec.market이 이력 최신가를 사용한다.
  const historyOnlySpec = applyPackageQuotes([], false, AWAKENING_2027_PACKAGE.rate, history)
  expect(historyOnlySpec.market.find((item) => item.marketId === 'awakening-aura')?.lowest).toBe(
    5_200_000
  )
})

it('24시간 25슬롯과 7일 169슬롯 경계, 3경로 순회수 골드 계산을 정확히 반영한다', async () => {
  const history = buildHistory(180)
  // 인덱스 155(최신 179에서 정확히 24시간 전)와 인덱스 11(정확히 168시간 전)에 경계 최저가 배치
  history.items['awakening-bundle'].listing[155] = 20_000_000
  history.items['awakening-bundle'].listing[11] = 15_000_000
  history.items['awakening-bundle'].listing[10] = 10_000_000
  // 인덱스 150은 결측 슬롯으로 설정해 3경로 값도 null이 됨을 검증한다.
  history.items['awakening-bundle'].listing[150] = 'missing'

  const { container, spec } = await renderMarket(false, history)

  await clickButton(container, '2027 각성의 서 패키지')
  // 기본 7일(169슬롯: 11..179)은 1,500만을 포함하고 10번 슬롯(1,000만)은 제외한다.
  expect(container.querySelector('.pkg27-market-facts')?.textContent).toContain('1,500만')

  await clickButton(container, '24시간')
  expect(container.querySelector('.pkg27-market-facts')?.textContent).toContain('2,000만')

  const routeMetrics = buildRouteRecoveryMetrics(spec, history, '7d')
  expect(routeMetrics.series).toHaveLength(3)
  expect(routeMetrics.series.every((line) => line.values.length === 169)).toBe(true)

  // 결측 슬롯(인덱스 150 -> 7일 슬라이스 내 150 - 11 = 139)은 통판매 경로에서 null이 된다.
  expect(routeMetrics.series[0].values[139]).toBeNull()

  // 최신 슬롯(인덱스 179)의 3경로 순회수 골드가 analyzePackage 결과와 정확히 일치한다.
  const lastIndex = history.scheduledAt.length - 1
  const lastPrices = Object.fromEntries(
    spec.market.map((item) => [
      item.marketId,
      {
        lowestListingGold: history.items[item.marketId].listing[lastIndex] as number,
        recentSaleGold: history.items[item.marketId].sales[lastIndex] as number
      }
    ])
  )
  const expected = analyzePackage(
    spec.definition!,
    { fetchedAt: history.scheduledAt[lastIndex], prices: lastPrices },
    {
      discountBps: 0,
      auctionFeeBps: Math.round(spec.fee * 100),
      wonPerMillionGold: spec.rate,
      purchases: spec.purchaseCount,
      scenarios: spec.routes
        .filter((route) => route.actions !== undefined)
        .map((route) => ({ id: route.value, actions: route.actions ?? [] }))
    }
  )

  for (const [index, scenario] of expected.scenarios.entries()) {
    expect(routeMetrics.series[index].values.at(-1)).toBe(scenario.rounds.at(-1)?.listing.netGold)
  }

  const bestScenario = expected.scenarios.reduce((best, current) => {
    const bestGold = best.rounds.at(-1)?.listing.netGold ?? -Infinity
    const currentGold = current.rounds.at(-1)?.listing.netGold ?? -Infinity

    if (currentGold > bestGold) {
      return current
    }

    return best
  })
  expect(routeMetrics.bestNetGold).toBe(bestScenario.rounds.at(-1)?.listing.netGold)
  expect(routeMetrics.bestLabel).toBe(
    spec.routes.find((route) => route.value === bestScenario.id)?.label
  )
})

it('모바일 컴팩트 표에서 BottomSheet를 열고 닫으며 PC 고정 상태에서 모바일 전환 시 선택한 품목을 표시한다', async () => {
  const { container, setViewportMobile } = await renderMarket(false, buildHistory(26))

  // PC에서 패키지를 고정한 뒤 모바일 폭으로 전환한다.
  await clickButton(container, '2027 각성의 서 패키지')
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain('고정됨')

  await setViewportMobile(true)
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()
  expect(document.querySelector('[role="dialog"]')).toBeNull()

  // 모바일에서는 모든 축약 품목명이 표시되고, 칭호 상자를 탭하면 이전 PC 고정 품목이 아닌 칭호 상자가 열린다.
  expect(findRowButton(container, 'awakening-bundle').textContent).toBe('패키지')
  expect(findRowButton(container, 'awakening-sera').textContent).toBe('세라 상자')
  expect(findRowButton(container, 'awakening-amplify-box').textContent).toBe('증폭권 상자')
  await clickButton(container, '칭호 상자')

  const dialog = document.querySelector('[role="dialog"]')
  expect(dialog).not.toBeNull()
  expect(dialog?.textContent).toContain('2027 각성의 서 칭호 상자')
  expect(dialog?.querySelector('.pkg27-market-facts')?.textContent).toContain('최근 거래가 대비')
  expect(dialog?.querySelector('.pkg27-market-facts')?.textContent).toContain('기간 최저500만')
  await clickButton(dialog!, '24시간')
  expect(dialog?.querySelector('.pkg27-market-facts')?.textContent).toContain('기간 최저510만')

  const closeButton = dialog?.querySelector<HTMLButtonElement>('button[aria-label="닫기"]')
  expect(closeButton).not.toBeNull()
  await act(async () => closeButton?.click())
  expect(document.querySelector('[role="dialog"]')).toBeNull()

  // 모바일 시세 보기에서 10개 순회수 대표 행을 탭하면 3경로 비교 시트가 열린다.
  await clickButton(container, '시세 보기')
  expect(findRowButton(container, '__route_recovery__').textContent).toBe('10개 순회수')
  await clickButton(container, '10개 순회수')
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('최고 회수 경로')
})

it('정시 직후 새 슬롯이 아직 도착하지 않았을 때만 짧은 간격으로 재시도하고 판매 종료 시 중단한다', () => {
  const slot = Date.parse('2027-01-02T03:00:00.000Z')
  const prevSlot = slot - PACKAGE_INTERVAL_MS

  expect(nextPackageMarketRefetchMs(slot + 40_000, prevSlot, false)).toBe(15_000)
  expect(nextPackageMarketRefetchMs(slot + 40_000, slot, false)).toBe(PACKAGE_INTERVAL_MS - 10_000)
  expect(nextPackageMarketRefetchMs(slot + 10 * 60_000, prevSlot, false)).toBe(
    PACKAGE_INTERVAL_MS - 10 * 60_000 + 30_000
  )
  expect(nextPackageMarketRefetchMs(slot + 40_000, prevSlot, true)).toBe(false)
  expect(nextPackageMarketRefetchMs(Date.parse(AWAKENING.saleEndsAt), slot, false)).toBe(false)
})
