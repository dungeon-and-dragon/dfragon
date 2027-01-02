// @vitest-environment jsdom
import { AWAKENING, PACKAGE_INTERVAL_MS } from '@dfragon/lib/package-analysis'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { PackageHistoryValue, PackageMarketHistory } from '#pages/blog/api/package-prices'
import { PackageCalculator } from './PackageCalculator'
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

async function renderMarket(mobile: boolean, history?: PackageMarketHistory, ended = false) {
  const matchMedia = window.matchMedia.bind(window)
  const media = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query) =>
      Object.assign(matchMedia(query), { matches: query === '(width < 768px)' && mobile })
    )
  onTestFinished(() => media.mockRestore())

  const checkedAt = history?.scheduledAt.at(-1) ?? '2027-01-01T00:00:05.000Z'
  const quotes = Object.keys(AWAKENING.items).map((marketId) => {
    const latestListing = history?.items[marketId]?.listing.at(-1)
    const latestSales = history?.items[marketId]?.sales.at(-1)

    return [
      {
        marketId,
        kind: 'listing' as const,
        gold: typeof latestListing === 'number' ? latestListing : null,
        checkedAt
      },
      {
        marketId,
        kind: 'sales' as const,
        gold: typeof latestSales === 'number' ? latestSales : null,
        checkedAt
      }
    ]
  })
  const spec = applyPackageQuotes(quotes.flat(), ended, AWAKENING_2027_PACKAGE.rate, history)

  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
  })

  await act(async () => {
    root.render(
      <PackageCalculator initialSpec={spec}>
        {(sections) => sections.map(({ id, body }) => <section key={id}>{body}</section>)}
      </PackageCalculator>
    )
  })

  return { container }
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

it('PC에서 기본 판매 희망가 모드와 우측 고정 호버 차트, 고정(Pin), 기간 전환과 닫기를 지원한다', async () => {
  const { container } = await renderMarket(false, buildHistory(30))

  // 기본 모드는 판매 희망가이며 차트 패널은 초기에는 닫혀 있다.
  expect(
    container.querySelector('input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]')
  ).not.toBeNull()
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()

  // 품목 클릭 시 우측 고정 패널이 열리고 고정됨 상태가 표시된다.
  await clickButton(container, '2027 각성의 서 패키지')
  const dock = container.querySelector('.pkg27-market-fixed-dock')
  expect(dock?.textContent).toContain('2027 각성의 서 패키지')
  expect(dock?.textContent).toContain('고정됨')
  expect(dock?.textContent).toContain('최근 거래가 대비')

  // 시세 보기로 전환해 10개 순회수 골드 3경로 비교와 기간 전환을 확인한다.
  await clickButton(container, '시세 보기')
  await clickButton(container, '10개 순회수 골드')
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain(
    '10개 순회수 골드'
  )
  expect(container.querySelector('.pkg27-market-facts')?.textContent).toContain('최고 회수 경로')

  await clickButton(container, '24시간')
  await clickButton(container, '전체')

  await clickButton(container, '닫기')
  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()
})

it('판매 희망가와 시세 보기 모드 전환 시 입력한 희망가와 계산 결과를 보존한다', async () => {
  const { container } = await renderMarket(false, buildHistory(26))

  const input = container.querySelector<HTMLInputElement>(
    'input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]'
  )!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    setter.call(input, '25000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  const kpiBefore = container.querySelector('.pkg27-kpi-grid')?.textContent
  expect(kpiBefore).toContain('실결제액356,000원')

  await clickButton(container, '시세 보기')
  expect(container.textContent).toContain('판매 희망가 (1)')
  await clickButton(container, '2027 각성의 서 칭호 상자')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toBe(kpiBefore)

  await clickButton(container, '판매 희망가 (1)')
  const restored = container.querySelector<HTMLInputElement>(
    'input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]'
  )!
  expect(restored.value).toBe('25,000,000')
})

it('출시 초반, 매물 없음, 결측, 판매 종료 상태를 일관되게 표시한다', async () => {
  const history = buildHistory(3, true)
  history.items['awakening-bundle'].listing = [30_000_000, 'missing', null]
  history.items['awakening-avatar'].listing = [5_100_000, 5_200_000, 'missing']
  const { container } = await renderMarket(false, history, true)

  expect(container.querySelector('.pkg27-market-toolbar')?.textContent).toContain('보관 시세')
  const comparison = container.querySelector('[data-layout="market-comparison"]')?.textContent ?? ''
  expect(comparison).toContain(MISSING_VALUE)
  expect(comparison).toContain('매물 없음')
  // 최신 슬롯이 수집 실패('missing')인 품목은 이전 관측값을 유지하고 매물 없음으로 덮어쓰지 않는다.
  expect(comparison).toContain('520만')

  await clickButton(container, '2027 각성의 서 패키지')
  expect(container.querySelector('.pkg27-market-fixed-dock')?.textContent).toContain('매물 없음')
})

it('24시간 기간 전환 시 양 끝점을 포함한 25개 슬롯으로 기간 최저와 최고를 계산한다', async () => {
  const history = buildHistory(30)
  // 인덱스 5(최신 29에서 정확히 24시간 전)에 기간 최저가 배치
  history.items['awakening-bundle'].listing[5] = 20_000_000
  const { container } = await renderMarket(false, history)

  await clickButton(container, '2027 각성의 서 패키지')
  await clickButton(container, '24시간')
  expect(container.querySelector('.pkg27-market-facts')?.textContent).toContain('2,000만')
})

it('모바일에서 행을 탭하면 공용 BottomSheet로 상세 차트를 열고 닫을 수 있다', async () => {
  const { container } = await renderMarket(true, buildHistory(26))

  expect(container.querySelector('.pkg27-market-fixed-dock')).toBeNull()
  expect(document.querySelector('[role="dialog"]')).toBeNull()

  await clickButton(container, '2027 각성의 서 패키지')
  const dialog = document.querySelector('[role="dialog"]')
  expect(dialog).not.toBeNull()
  expect(dialog?.textContent).toContain('2027 각성의 서 패키지')
  expect(dialog?.textContent).toContain('최근 거래가 대비')

  const closeButton = dialog?.querySelector<HTMLButtonElement>('button[aria-label="닫기"]')
  if (closeButton) {
    await act(async () => closeButton.click())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  }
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
