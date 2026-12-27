import { expect, test } from 'vitest'
import { calculate, defaults, latest } from './calculator'

test('직접 입력한 이득과 0원을 유지해 최신 시세 적용 전 예상액과 적용 후 누적 부담액이 일치한다', () => {
  const input = {
    ...defaults,
    discount: 0,
    fee: 0,
    rate: 1000,
    prices: { ...defaults.prices, card: 4_000_000 },
    benefits: { exchange: { 1: 40_000, 2: 0 } }
  }

  const before = calculate(input, false).active
  const after = calculate({ ...input, prices: latest }, false).active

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
  const { routes } = calculate({ ...defaults, benefits }, true)

  expect(routes.find((route) => route.value === 'split')?.current).toBeNull()
  expect(routes.find((route) => route.value === 'exchange')?.current).toBe(105_817)
  expect(routes.find((route) => route.value === 'keep')?.current).toBe(151_152)
})
