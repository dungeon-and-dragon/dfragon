// @vitest-environment jsdom
import { AWAKENING, type PackageQuote } from '@dfragon/lib/package-analysis'
import { expect, test } from 'vitest'
import { computePackage } from './calculate-package'
import { applyPackageQuotes } from './usePackageMarket'

const checkedAt = '2027-01-27T20:50:00.000Z'
const prices: Record<string, number> = {
  'awakening-amplify-box': 10_000_000,
  awakeningAura: 2_000_000
}
const quotes: PackageQuote[] = Object.keys(AWAKENING.items).map((marketId) => ({
  marketId,
  kind: marketId.startsWith('awakening-') ? 'listing' : 'sales',
  gold: prices[marketId] ?? 1_000_000,
  checkedAt
}))

test('각성의 서 10세트에서 패키지 코인 150개로 증폭권 상자 7개만 팔고 보유한 종결 보상을 제외한다', () => {
  const spec = applyPackageQuotes(quotes, true)
  expect(spec.statusLabel).toBe('판매 종료')
  expect(spec.fetchedAt).toBe(checkedAt)
  const { active, routes } = computePackage(spec, new Set(['awakeningAura']))
  expect(routes.map((item) => item.netGold)).toEqual([9_700_000, 48_500_000, 67_900_000])
  expect(active.value).toBe('exchange')
  expect(active.replacementGold).toBe(1_000_000)
  expect(active.rounds[0].recoveredWon).toBe(0)
  expect(active.rounds[1].recoveredWon).toBe(9700)
  expect(active.cost).toBe(356_000 - 67_900)
})

test('시세가 없는 경로와 종료 이후의 시세는 최저 부담액 비교에서 뺀다', () => {
  const spec = applyPackageQuotes(
    [
      { marketId: 'awakening-bundle', kind: 'listing', gold: 1_000_000, checkedAt },
      {
        marketId: 'awakening-amplify-box',
        kind: 'listing',
        gold: 10_000_000,
        checkedAt: AWAKENING.saleEndsAt
      }
    ],
    true
  )
  const { active, routes } = computePackage(spec, new Set())
  expect(routes.map((item) => item.netGold)).toEqual([9_700_000, null, null])
  expect(active.value).toBe('whole')
  expect(active.replacementGold).toBeNull()
})

test('첫 시세를 받기 전과 보관된 시세가 없을 때에도 결제액과 보상을 표시한다', () => {
  for (const ended of [true, false]) {
    const spec = applyPackageQuotes([], ended)
    expect(spec.marketReference).toContain('미확인')
    expect(spec.fetchedAt).toBeUndefined()
    const result = computePackage(spec, new Set())
    expect(result.active.cost).toBeNull()
    expect(result.payment).toBe(356_000)
    expect(result.active.rounds).toHaveLength(10)
  }
})
