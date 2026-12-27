import { expect, test } from 'vitest'
import { analysis, latest, latestSnapshot } from '#testing/story-support/package-fixture'
import { calculate, defaultInputs } from './calculator'

const defaults = defaultInputs(analysis)

test('직접 입력한 이득과 0원을 유지해 최신 시세 적용 전 예상액과 적용 후 누적 부담액이 일치한다', () => {
  const input = {
    ...defaults,
    tiers: [],
    fee: 0,
    rate: 1000,
    prices: { ...defaults.prices, card: 4_000_000 },
    benefits: { exchange: { 1: 40_000, 2: 0 } }
  }

  const before = calculate(analysis, input, latestSnapshot).active
  const after = calculate(analysis, { ...input, prices: latest }, latestSnapshot).active

  expect(before.cost).toBe(56_000)
  expect(before.current).toBe(63_400)
  expect(after.cost).toBe(before.current)
  expect(after.rounds[9].cumulative).toBe(before.current)
  expect(after.current).toBe(after.cost)
  expect(after.equivalentWon).toBe(23_000)
  expect(after.savings).toBe(-40_400)
})

test('일부 시세가 없으면 해당 판매 경로만 비교에서 제외하고 다른 경로의 이득은 따로 반영한다', () => {
  const benefits = { split: { 1: 0 }, exchange: { 1: 40_000 } }
  const partial = {
    ...latestSnapshot,
    prices: {
      ...latestSnapshot.prices,
      aura: { lowestListingGold: null, recentSaleGold: 4_000_000 }
    }
  }
  const { routes } = calculate(analysis, { ...defaults, benefits }, partial)

  expect(routes.find((route) => route.value === 'split')?.current).toBeNull()
  expect(routes.find((route) => route.value === 'exchange')?.current).toBe(122_757)
  expect(routes.find((route) => route.value === 'keep')?.current).toBe(168_092)
})

test('15만 원 한도를 4회차 도중에 소진하면 남은 금액은 정가로 결제한다', () => {
  const { active, charge, routes } = calculate(analysis, defaults, latestSnapshot)
  expect(charge.remainder).toBe(242_000)
  expect(charge.saved).toBe(10_500)
  expect(charge.effectiveDiscount).toBe(2.68)
  expect(active.rounds.map((round) => round.payment)).toEqual([
    36_456, 36_456, 36_456, 36_932, 39_200, 39_200, 39_200, 39_200, 39_200, 39_200
  ])
  expect(active.rounds[3].paidTotal).toBe(146_300)
  expect(active.rounds[9].paidTotal).toBe(381_500)
  expect(routes.map((route) => route.payment)).toEqual([381_500, 381_500, 381_500, 381_500])
  expect(active.cost).toBe(144_494)
  expect(active.current).toBe(141_416)
  expect(active.rate).toBe(6212)
})

test('할인율이 높은 구간을 먼저 쓰고 각 구간의 충전 한도와 구매액을 넘지 않는다', () => {
  const tiers = [
    { id: 1, discount: 5, limit: 300_000 },
    { id: 2, discount: 10, limit: 150_000 }
  ]

  const input = { ...defaults, tiers }
  const { active, charge } = calculate(analysis, input, latestSnapshot)
  expect(charge.allocations.get(2)).toEqual({ applied: 150_000, paid: 135_000 })
  expect(charge.allocations.get(1)).toEqual({ applied: 242_000, paid: 229_900 })
  expect(charge.remainder).toBe(0)
  expect(active.rounds[3].payment).toBe(35_620)
  expect(active.payment).toBe(364_900)
  expect(active.cost).toBe(127_894)
  expect(active.current).toBe(124_816)
  expect(active.current).toBe(
    calculate(analysis, { ...input, prices: latest }, latestSnapshot).active.cost
  )
})

test('구간을 비우거나 한도가 0원이면 정가를 내고 전액 할인 시 회수율은 비운다', () => {
  for (const tiers of [[], [{ id: 1, discount: 100, limit: 0 }]]) {
    const { active, charge } = calculate(analysis, { ...defaults, tiers }, latestSnapshot)
    expect(active.payment).toBe(392_000)
    expect(charge.remainder).toBe(392_000)
    expect(charge.effectiveDiscount).toBe(0)
  }

  const tiers = [{ id: 1, discount: 100, limit: 392_000 }]
  const { active } = calculate(analysis, { ...defaults, tiers }, latestSnapshot)
  expect(active.payment).toBe(0)
  expect(active.rate).toBeNull()
})

test.each([null, 'shared'])(
  '대체 상품이 %s인 귀속 보상도 직접 입력한 가치와 보유 여부를 따로 반영한다',
  (equivalentMarketId) => {
    const reward = { kind: 'boundReward', equivalentMarketId } as const
    const items = { ...analysis.definition.items, finalTitle: reward, finalCreature: reward }
    const article = { ...analysis, definition: { ...analysis.definition, items } }
    const input = defaultInputs(article)
    expect(calculate(article, input).active.replacement).toBe(23_000_000)
    input.rewards.finalTitle.gold = 3_000_000
    input.rewards.finalCreature.owned = true
    expect(calculate(article, input).active.replacement).toBe(3_000_000)
    expect(items.finalTitle.equivalentMarketId).toBe(equivalentMarketId)
  }
)
