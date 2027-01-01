// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { computePackage } from './calculate-package'
import {
  defaultNaverOptions,
  naverCoupons,
  planNaverCharge,
  type NaverOptions
} from './naver-charge'
import { AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from './packages-data'

function allCoupons(count: number): NaverOptions {
  return {
    ...defaultNaverOptions,
    count,
    accounts: defaultNaverOptions.accounts.map((account) => ({
      ...account,
      coupons: naverCoupons.map((coupon) => coupon.minimum)
    }))
  }
}

test('한 ID에서 각 쿠폰을 한 번씩 쓰고 남은 세라는 10만씩 나눠 전환한다', () => {
  const plan = planNaverCharge(368_000, allCoupons(1))
  expect(plan.gameCash).toBe(329_400)
  expect(plan.discount).toBe(38_600)
  expect(plan.accounts).toHaveLength(1)
  expect(plan.accounts[0].transfers.filter((transfer) => transfer.discount === 0)).toEqual([
    { amount: 100_000, discount: 0 },
    { amount: 4_000, discount: 0 }
  ])
})

test('세 ID에서 할인 합계가 최대인 조합을 찾아 보조 ID의 세라를 전액 선물한다', () => {
  const plan = planNaverCharge(368_000, allCoupons(3))
  expect(plan.discount).toBe(55_700)
  expect(plan.gameCash).toBe(312_300)
  expect(plan.accounts).toHaveLength(3)
  expect(plan.accounts[0].gifts).toEqual([])
  expect(plan.accounts.reduce((sum, account) => sum + account.sera, 0)).toBe(368_000)
  for (const account of plan.accounts) {
    expect(account.transfers.reduce((sum, transfer) => sum + transfer.amount, 0)).toBe(account.sera)
    expect(account.transfers.reduce((sum, transfer) => sum + transfer.discount, 0)).toBe(
      account.discount
    )
    expect(account.gameCash).toBe(account.sera - account.discount)
    const used = account.transfers.filter((transfer) => transfer.discount > 0)
    expect(new Set(used.map((transfer) => transfer.discount)).size).toBe(used.length)
  }
  for (const helper of plan.accounts.slice(1)) {
    const sent = helper.gifts.reduce((sum, gift) => sum + gift.value * gift.count, 0)
    expect(sent).toBe(helper.sera)
    expect(sent % 5_000).toBe(0)
  }
})

test('보유 쿠폰과 선물 한도를 ID별로 적용하고 전환 단위 잔액은 본계정에 둔다', () => {
  const options = allCoupons(3)
  options.accounts[0].coupons = []
  options.accounts[1] = { coupons: [3_000, 10_000], giftLimit: 9_999 }
  options.accounts[2].giftLimit = 0
  const plan = planNaverCharge(36_800, options)
  expect(plan.surplus).toBe(200)
  expect(plan.gameCash).toBe(36_700)
  expect(plan.accounts.map((account) => account.sera)).toEqual([32_000, 5_000, 0])
  expect(plan.accounts[1].gifts).toEqual([{ value: 5_000, count: 1 }])
  expect(plan.accounts[1].transfers).toEqual([
    { amount: 3_000, discount: 300 },
    { amount: 2_000, discount: 0 }
  ])
})

test('네이버 결제는 일반 충전 할인과 중복하지 않고 예상 적립을 따로 계산한다', () => {
  const spec = AWAKENING_2027_PACKAGE
  const regular = computePackage(spec, new Set())
  expect(regular.payment).toBe(356_000)
  const options: NaverOptions = {
    ...defaultNaverOptions,
    method: 'culture',
    moneyReward: 2.5,
    pointsReward: 1,
    purchaseDiscount: 8
  }
  const result = computePackage(spec, new Set(), options)
  expect(result.naver?.methods).toEqual({
    money: { payment: 368_000, reward: 9_200 },
    points: { payment: 368_000, reward: 3_680 },
    culture: { payment: 360_170, reward: 3_680 }
  })
  expect(result.payment).toBe(360_170)
  expect(result.active.cost).toBeNull()
  expect(result.active.rounds[0].cumulativeCost).toBeNull()
  expect(result.active.savingsWon).toBeNull()
})

test('판매 경로와 회차의 부담액, 실사용 절약액은 같은 결제액 기준으로 바뀐다', () => {
  const spec = FOREST_BAND_PACKAGE
  const regular = computePackage(spec, new Set())
  const result = computePackage(spec, new Set(), allCoupons(1))
  expect(result.payment).toBe(353_400)
  expect(result.active.rounds[0].payment).toBe(33_800)
  expect(result.active.cost).toBe(-24_512)
  expect(result.active.savingsWon).toBe(Number(regular.active.savingsWon) + 26_600)
  for (const route of result.routes) {
    expect(route.payment).toBe(result.payment)
    expect(route.rounds.reduce((sum, round) => sum + round.payment, 0)).toBe(result.payment)
    expect(route.rounds.reduce((sum, round) => sum + Number(round.additionalCost), 0)).toBe(
      route.cost
    )
    expect(route.rounds.at(-1)?.cumulativeCost).toBe(route.cost)
  }
})
