import {
  type Calculation,
  calculateUpgrade,
  compareTicket,
  type Passage,
  type Slot
} from '#entities/amplify'
import { MATERIALS, type Ticket } from './market'

export type Plan = ReturnType<typeof calculateUpgrade>

function withPrices<T>(compute: () => T) {
  try {
    return compute()
  } catch (error) {
    if (error instanceof RangeError && Object.hasOwn(MATERIALS, error.message)) {
      return null
    }
    throw error
  }
}

function mixedReinforcement(slots: Slot[], options: Calculation) {
  const weapon = slots.filter((slot) => slot.gear === 'weapon')
  const armor = slots.filter((slot) => slot.gear === 'other')
  const safe = calculateUpgrade(weapon, { ...options, strategy: 'safe' })
  if (!armor.length) {
    return safe
  }
  const normal = calculateUpgrade(armor, { ...options, strategy: 'normal' })
  const expected = {
    total: safe.expected.total + normal.expected.total,
    gold: safe.expected.gold + normal.expected.gold,
    materials: { ...safe.expected.materials, ...normal.expected.materials }
  }

  const routes = [...normal.routes]
  routes.splice(
    slots.findIndex((slot) => slot.gear === 'weapon'),
    0,
    ...safe.routes
  )

  return { expected, maximum: null, routes }
}

export function comparePlans(slots: Slot[], options: Calculation) {
  const normal = withPrices(() => calculateUpgrade(slots, { ...options, strategy: 'normal' }))
  const rows = [{ method: '일반', plan: normal, partial: false }]
  const amplify = options.kind === 'amplify'
  const weapon = slots.find((slot) => slot.gear === 'weapon')
  if (amplify) {
    const capped = slots
      .filter((slot) => slot.current < 10)
      .map((slot) => ({ ...slot, target: Math.min(slot.target, 10) }))
    if (capped.length) {
      const partial = slots.some((slot) => slot.target > 10)
      const plan = withPrices(() => calculateUpgrade(capped, { ...options, strategy: 'safe' }))
      rows.push({ method: '안전 (+10까지)', plan, partial })
    }
  } else if (weapon && weapon.target <= 12) {
    const method = slots.length > 1 ? '무기 안전 + 방어구 일반' : '안전'
    const plan = withPrices(() => mixedReinforcement(slots, options))
    rows.push({ method, plan, partial: false })
  }

  const optimal = withPrices(() => calculateUpgrade(slots, options))
  const best = { method: '최적 루트', plan: optimal, partial: false }
  const same = rows.find(
    (row) => !row.partial && optimal && row.plan?.expected.total === optimal.expected.total
  )
  if (amplify || !same) {
    rows.push(best)
  }

  if (amplify && slots.some((slot) => slot.target > 10)) {
    const purify: Calculation = { ...options, onBreak: 'purify' }
    const budget =
      withPrices(() => calculateUpgrade(slots, purify)) ??
      withPrices(() => calculateUpgrade(slots, { ...purify, strategy: 'normal' }))
    rows.push({ method: '거지증폭', plan: budget, partial: false })
  }
  const recommended =
    rows.find((row) => row === best && row.plan) ??
    same ??
    rows.find((row) => !row.partial && row.plan)

  return { rows, recommended }
}

export function ticketSaving(ticket: Ticket, options: Calculation) {
  const { price, eligible, level, chance } = ticket
  if (price === null) {
    return null
  }
  let total = 0
  for (const slot of eligible) {
    const conditions = { eligible: true, chance, failureLevel: slot.current }
    const safe = options.kind === 'amplify' || slot.gear === 'weapon'
    const fallback = safe
      ? withPrices(() =>
          compareTicket(slot, { ...options, strategy: 'safe' }, level, price, conditions)
        )
      : null
    const comparison =
      withPrices(() => compareTicket(slot, options, level, price, conditions)) ??
      withPrices(() =>
        compareTicket(slot, { ...options, strategy: 'normal' }, level, price, conditions)
      ) ??
      fallback
    if (!comparison) {
      return null
    }
    total += comparison.saving
  }

  return total
}

function routeLabel(route: Passage[], kind: string) {
  const groups: string[] = []
  let start = route[0].target
  for (const [i, step] of route.entries()) {
    const next = route[i + 1]
    if (next?.method === step.method && next.target === step.target + 1) {
      continue
    }
    const range = start === step.target ? `+${start}` : `+${start}~${step.target}`
    groups.push(`${range} ${step.method === 'safe' ? '안전' : '일반'} ${kind}`)
    start = next?.target
  }

  return groups.join(' / ')
}

function recoverySteps(route: Passage[]) {
  const seen = new Set(route.map((step) => step.target))
  const recovery: Passage[] = []
  function visit(step: Passage) {
    if (step.chances[0] === 100) {
      return
    }
    for (const previous of step.recovery) {
      if (!seen.has(previous.target)) {
        seen.add(previous.target)
        recovery.push(previous)
        visit(previous)
      }
    }
  }

  route.forEach(visit)

  return recovery.sort((a, b) => a.target - b.target)
}

export function routeSummary(plan: Plan, slots: Slot[], options: Calculation) {
  const kind = options.kind === 'amplify' ? '증폭' : '강화'
  const labels = new Set<string>()
  for (const [index, route] of plan.routes.entries()) {
    const gear = slots[index].gear === 'weapon' ? '무기' : '방어구'
    const prefix = slots.length > 1 ? gear + ' ' : ''
    const recovery = recoverySteps(route)
    const suffix = recovery.length ? ` (복구 ${routeLabel(recovery, kind)})` : ''
    labels.add(prefix + routeLabel(route, kind) + suffix)
  }

  return [...labels].join(' / ')
}
