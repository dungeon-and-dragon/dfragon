import {
  type Calculation,
  calculateUpgrade,
  estimatePercentiles,
  type Passage,
  type Slot
} from '#entities/amplify'
import { MATERIALS } from './market'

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

function comparisonRow(method: string, plan: Plan | null, partial = false) {
  const samples = plan ? estimatePercentiles(plan) : null

  return { method, plan, partial, samples }
}

export function comparePlans(slots: Slot[], options: Calculation) {
  const normal = withPrices(() => calculateUpgrade(slots, { ...options, strategy: 'normal' }))
  const rows = [comparisonRow('일반', normal)]
  const amplify = options.kind === 'amplify'
  const weapon = slots.find((slot) => slot.gear === 'weapon')
  if (amplify) {
    const capped = slots
      .filter((slot) => slot.current < 10)
      .map((slot) => ({ ...slot, target: Math.min(slot.target, 10) }))
    if (capped.length) {
      const partial = slots.some((slot) => slot.target > 10)
      const plan = withPrices(() => calculateUpgrade(capped, { ...options, strategy: 'safe' }))
      const method = partial ? '안전 증폭' : '안전 (+10까지)'
      rows.push(comparisonRow(method, plan, partial))
    }
  } else if (weapon && weapon.target <= 12) {
    const method = slots.length > 1 ? '무기 안전 + 방어구 일반' : '안전'
    const plan = withPrices(() => mixedReinforcement(slots, options))
    rows.push(comparisonRow(method, plan))
  }

  const optimal = withPrices(() => calculateUpgrade(slots, options))
  const same = rows.find(
    (row) => !row.partial && optimal && row.plan?.expected.total === optimal.expected.total
  )
  const best = amplify || !same ? comparisonRow('최적 루트', optimal) : same
  if (best !== same) {
    rows.push(best)
  }

  if (amplify && slots.some((slot) => slot.target > 10)) {
    const purify: Calculation = { ...options, onBreak: 'purify' }
    const budget =
      withPrices(() => calculateUpgrade(slots, purify)) ??
      withPrices(() => calculateUpgrade(slots, { ...purify, strategy: 'normal' }))
    rows.push(comparisonRow('거지증폭', budget))
  }
  const complete = rows.filter((row) => !row.partial)
  const partial = rows.find((row) => row.partial)
  const recommended = best.plan ? best : complete.find((row) => row.plan)

  return { rows: complete, partial, recommended }
}

export type RouteSegment = { range: string; method: Passage['method'] }

function routeSegments(route: Passage[]) {
  const groups: RouteSegment[] = []
  let start = route[0]?.target
  for (const [i, step] of route.entries()) {
    const next = route[i + 1]
    if (next?.method === step.method && next.target === step.target + 1) {
      continue
    }
    const range = start === step.target ? `+${start}` : `+${start}~${step.target}`
    groups.push({ range, method: step.method })
    start = next?.target
  }

  return groups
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

export function routeSummary(plan: Plan, slots: Slot[]) {
  const groups = new Map<
    string,
    { gears: Set<string>; steps: RouteSegment[]; recovery: RouteSegment[] }
  >()
  for (const [index, route] of plan.routes.entries()) {
    const gear = slots[index].gear === 'weapon' ? '무기' : '방어구'
    const steps = routeSegments(route)
    const recovery = routeSegments(recoverySteps(route))
    const key = JSON.stringify([steps, recovery])
    const group = groups.get(key)
    if (group) {
      group.gears.add(gear)
    } else {
      groups.set(key, { gears: new Set([gear]), steps, recovery })
    }
  }

  return [...groups].map(([key, { gears, steps, recovery }]) => ({
    key,
    label: groups.size > 1 ? [...gears].join(', ') : null,
    steps,
    recovery
  }))
}
