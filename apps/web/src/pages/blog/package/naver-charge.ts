import { allocateCharge } from './allocate-charge'
import type { ChargeTierSpec, StandardPlan } from './package-types'

export type PaymentMethod = 'money' | 'points' | 'culture'

export type NaverAccount = {
  coupons: number[]
  giftLimit: number | null
}

export type NaverOptions = {
  count: number
  accounts: NaverAccount[]
  method: PaymentMethod
  tiers: readonly ChargeTierSpec[]
  purchaseDiscount: number
  conversionFee: number
  moneyReward: number
  pointsReward: number
}

export const defaultNaverOptions: NaverOptions = {
  count: 1,
  accounts: Array.from({ length: 3 }, () => ({ coupons: [], giftLimit: null })),
  method: 'money',
  tiers: [],
  purchaseDiscount: 0,
  conversionFee: 6,
  moneyReward: 0,
  pointsReward: 0
}

export const naverCoupons = [
  { minimum: 1_000, discount: 100 },
  { minimum: 3_000, discount: 300 },
  { minimum: 10_000, discount: 1_200 },
  { minimum: 30_000, discount: 5_000 },
  { minimum: 50_000, discount: 7_000 },
  { minimum: 70_000, discount: 10_000 },
  { minimum: 100_000, discount: 15_000 }
]

type Coupon = (typeof naverCoupons)[number]
type Selection = { sera: number; discount: number; coupons: Coupon[] }

export type AccountPlan = {
  sera: number
  discount: number
  gameCash: number
  transfers: { amount: number; discount: number }[]
  gifts: { value: number; count: number }[]
}

export type NaverPlan = {
  accounts: AccountPlan[]
  gameCash: number
  discount: number
  surplus: number
  charge: StandardPlan
  methods: Record<PaymentMethod, { payment: number; reward: number }>
}

const MAX_TRANSFER = 100_000
const TRANSFER_UNIT = 1_000
const GIFT_UNIT = 5_000
const GIFT_VALUES = [50_000, 30_000, 10_000, GIFT_UNIT]

function couponSelections(account: NaverAccount) {
  const selections: Selection[] = [{ sera: 0, discount: 0, coupons: [] }]

  for (const coupon of naverCoupons) {
    if (!account.coupons.includes(coupon.minimum)) {
      continue
    }

    const added = selections.map((selection) => ({
      sera: selection.sera + coupon.minimum,
      discount: selection.discount + coupon.discount,
      coupons: [coupon, ...selection.coupons]
    }))
    selections.push(...added)
  }

  return selections.sort((a, b) => b.discount - a.discount)
}

function allocateCoupons(total: number, accounts: NaverAccount[]) {
  const [main, ...helpers] = accounts
  const choices = couponSelections(main)
  let best: Selection[] = []
  let bestDiscount = -1
  let leastGift = 0

  // 같은 쿠폰 조합에서 선물을 늘려도 본계정이 쓸 수 있는 쿠폰은 늘지 않는다.
  const giftChoices = helpers.map((account) =>
    couponSelections(account)
      .map((choice) => ({ ...choice, sera: Math.ceil(choice.sera / GIFT_UNIT) * GIFT_UNIT }))
      .filter((choice) => choice.sera <= Math.max(0, account.giftLimit ?? total))
  )

  function compare(gifts: Selection[], sent: number, discount: number) {
    if (gifts.length < helpers.length) {
      for (const gift of giftChoices[gifts.length]) {
        if (sent + gift.sera <= total) {
          compare([...gifts, gift], sent + gift.sera, discount + gift.discount)
        }
      }

      return
    }

    const remainder = total - sent
    const mainChoice = choices.find((choice) => choice.sera <= remainder)
    if (!mainChoice) {
      return
    }

    const combined = discount + mainChoice.discount
    if (combined > bestDiscount || (combined === bestDiscount && sent < leastGift)) {
      best = [{ ...mainChoice, sera: remainder }, ...gifts]
      bestDiscount = combined
      leastGift = sent
    }
  }

  compare([], 0, 0)

  return best
}

function planAccount({ sera, discount, coupons }: Selection, index: number): AccountPlan {
  const transfers = coupons.map((coupon) => ({ amount: coupon.minimum, discount: coupon.discount }))
  let remaining = sera - transfers.reduce((sum, transfer) => sum + transfer.amount, 0)
  while (remaining > 0) {
    const amount = Math.min(remaining, MAX_TRANSFER)
    transfers.push({ amount, discount: 0 })
    remaining -= amount
  }

  const gifts: AccountPlan['gifts'] = []
  let toSend = index === 0 ? 0 : sera
  for (const value of GIFT_VALUES) {
    const count = Math.floor(toSend / value)
    if (count > 0) {
      gifts.push({ value, count })
      toSend -= value * count
    }
  }

  return { sera, discount, gameCash: sera - discount, transfers, gifts }
}

export function planNaverCharge(amount: number, options: NaverOptions): NaverPlan {
  const total = Math.ceil(amount / TRANSFER_UNIT) * TRANSFER_UNIT
  const accounts = allocateCoupons(total, options.accounts.slice(0, options.count)).map(planAccount)
  const discount = accounts.reduce((sum, account) => sum + account.discount, 0)
  const gameCash = total - discount
  const { payment, plan: charge } = allocateCharge(gameCash, options.tiers)
  const { remainder } = charge
  const directPayment = payment - remainder
  const moneyReward = Math.round((remainder * options.moneyReward) / 100)
  const pointsReward = Math.round((remainder * options.pointsReward) / 100)
  const culturePayment = Math.round(
    (remainder * (100 - options.purchaseDiscount)) / (100 - options.conversionFee)
  )

  return {
    accounts,
    gameCash,
    discount,
    surplus: total - amount,
    charge,
    methods: {
      money: { payment, reward: moneyReward },
      points: { payment, reward: pointsReward },
      culture: { payment: directPayment + culturePayment, reward: pointsReward }
    }
  }
}
