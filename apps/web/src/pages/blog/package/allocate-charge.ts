import type { ChargeTierSpec } from './package-types'

const BASIS_POINTS = 10_000

export function allocateCharge(amount: number, tiers: readonly ChargeTierSpec[]) {
  const rows = tiers.map((tier) => ({ ...tier, applied: 0, saved: 0 }))
  let remainder = amount
  let discounted = 0

  for (const row of rows.toSorted((a, b) => b.discount - a.discount)) {
    const applied = row.discount > 0 ? Math.min(remainder, row.limit ?? remainder) : 0
    const discountBps = Math.round(row.discount * 100)
    const paid = Math.round((applied * (BASIS_POINTS - discountBps)) / BASIS_POINTS)
    row.applied = applied
    row.saved = applied - paid
    remainder -= applied
    discounted += paid
  }

  return { payment: discounted + remainder, plan: { rows, remainder } }
}
