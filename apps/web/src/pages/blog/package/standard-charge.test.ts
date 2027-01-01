// @vitest-environment jsdom
import { FOREST_BAND } from '@dfragon/lib/package-analysis'
import { expect, test } from 'vitest'
import { computePackage } from './calculate-package'
import { defaultNaverOptions } from './naver-charge'
import { AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from './packages-data'

const tiers = [
  { label: '넥슨캐시', discount: 6, limit: 200_000 },
  { label: '지류 상품권', discount: 8.25, limit: 100_000 }
]

test('판매 경로 순서를 유지하고 시세에 따라 요약과 회차 계산에 최저 부담 경로를 쓴다', () => {
  const spec = FOREST_BAND_PACKAGE
  const original = computePackage(spec, new Set())
  expect(original.active.value).toBe('exchange')
  const market = spec.market.map((item) =>
    item.marketId === FOREST_BAND.marketIds.bundle ? { ...item, lowest: 50_000_000 } : item
  )
  const result = computePackage({ ...spec, market }, new Set())
  expect(result.routes.map((route) => route.value)).toEqual(spec.routes.map((route) => route.value))
  expect(result.active.value).toBe('whole')
  expect(result.active.isLowestCost).toBe(true)
  expect(result.active.rounds.at(-1)?.cumulativeCost).toBe(result.active.cost)
})

test('코인 교환으로 회수한 골드 환산액이 결제액보다 크면 누적 순부담이 줄어든다', () => {
  const { active } = computePackage(FOREST_BAND_PACKAGE, new Set())
  expect(active.rounds[1].cumulativeCost).toBe(6_512)
  expect(active.rounds[2]).toMatchObject({
    payment: 36_848,
    recoveredWon: 37_792,
    additionalCost: -944,
    cumulativeCost: 5_568
  })
  expect(active.rounds.at(-1)?.cumulativeCost).toBe(2_088)
})

test('골드 환산율을 바꾸면 판매 회수액과 순부담만 바뀌고 결제액은 유지된다', () => {
  const { active } = computePackage({ ...FOREST_BAND_PACKAGE, rate: 2_000 }, new Set())
  expect(active.rounds[0]).toMatchObject({
    payment: 36_848,
    recoveredWon: 67_184,
    additionalCost: -30_336,
    cumulativeCost: -30_336
  })
  expect(active.rounds.at(-1)?.cumulativeCost).toBe(active.cost)
})

test('시세를 확인하지 못한 경로는 최저 부담으로 표시하지 않는다', () => {
  const result = computePackage(AWAKENING_2027_PACKAGE, new Set())
  expect(result.routes.some((route) => route.isLowestCost)).toBe(false)
  expect(result.active.cost).toBeNull()
  expect(result.active.rounds[2]).toMatchObject({
    payment: 34_592,
    recoveredWon: null,
    additionalCost: null,
    cumulativeCost: null
  })
  expect(result.active.rounds.at(-1)?.paidTotal).toBe(result.payment)
})

test('일반 계정은 할인율이 높은 수단부터 한도까지 적용하고 남은 금액은 정가로 충전한다', () => {
  const result = computePackage(FOREST_BAND_PACKAGE, new Set(), undefined, tiers)
  expect(result.standard).toEqual({
    rows: [
      { ...tiers[0], applied: 200_000, saved: 12_000 },
      { ...tiers[1], applied: 100_000, saved: 8_250 }
    ],
    remainder: 92_000
  })
  expect(result.payment).toBe(371_750)
  expect(result.active.rounds[0].payment).toBe(35_966)
  expect(result.active.rounds[2].paidTotal).toBe(108_294)
  expect(result.active.cost).toBe(-6_162)
  expect(result.active.savingsWon).toBe(75_607)
  expect(result.routes.every((route) => route.payment === 371_750)).toBe(true)
})

test('한도 미적용과 한도 0원을 구분하고 같은 충전액에 할인을 두 번 적용하지 않는다', () => {
  const unlimited = { ...tiers[1], limit: null }
  const result = computePackage(AWAKENING_2027_PACKAGE, new Set(), undefined, [tiers[0], unlimited])
  expect(result.standard?.rows.map((row) => row.applied)).toEqual([0, 368_000])
  expect(result.payment).toBe(337_640)
  expect(result.active.cost).toBeNull()
  const disabled = computePackage(AWAKENING_2027_PACKAGE, new Set(), undefined, [
    tiers[0],
    { ...unlimited, limit: 0 }
  ])
  expect(disabled.payment).toBe(356_000)
})

test('네이버 채널링으로 전환하면 일반 계정 할인은 계산에 포함하지 않는다', () => {
  const result = computePackage(AWAKENING_2027_PACKAGE, new Set(), defaultNaverOptions, tiers)
  expect(result.standard).toBeUndefined()
  expect(result.payment).toBe(368_000)
})
