import type { ChargeTierSpec } from './package-types'

const BASIS_POINTS = 10_000

function bonusFactor(tier: { bonus: number }) {
  return BASIS_POINTS + Math.round(tier.bonus * 100)
}

export function effectiveDiscount(tier: ChargeTierSpec) {
  if ('bonus' in tier) {
    const factor = bonusFactor(tier)

    return (factor - BASIS_POINTS) / factor
  }

  return Math.round(tier.discount * 100) / BASIS_POINTS
}

export function cashLimit(tier: ChargeTierSpec) {
  if (effectiveDiscount(tier) <= 0) {
    return 0
  }

  if (tier.limit === null) {
    return Infinity
  }

  if ('bonus' in tier) {
    return Math.floor((tier.limit * bonusFactor(tier)) / BASIS_POINTS)
  }

  return tier.limit
}

function paymentForCash(applied: number, tier: ChargeTierSpec) {
  if ('bonus' in tier) {
    return Math.ceil((applied * BASIS_POINTS) / bonusFactor(tier))
  }

  const discountBps = Math.round(tier.discount * 100)

  return Math.round((applied * (BASIS_POINTS - discountBps)) / BASIS_POINTS)
}

export function allocateCharge(amount: number, tiers: readonly ChargeTierSpec[]) {
  const rows = tiers.map((tier) => ({ ...tier, applied: 0, saved: 0 }))
  let remainder = amount
  let discounted = 0

  for (const row of rows.toSorted((a, b) => effectiveDiscount(b) - effectiveDiscount(a))) {
    const applied = Math.min(remainder, cashLimit(row))
    const paid = paymentForCash(applied, row)
    row.applied = applied
    row.saved = applied - paid
    remainder -= applied
    discounted += paid
  }

  return { payment: discounted + remainder, plan: { rows, remainder } }
}
