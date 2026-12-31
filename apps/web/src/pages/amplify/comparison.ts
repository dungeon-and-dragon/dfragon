import {
  type Budget,
  type Calculation,
  calculateUpgrade,
  estimatePercentiles,
  type Material,
  type Passage,
  type UpgradeKind
} from '#entities/amplify'
import { MATERIALS } from './market'
import type { TargetSlot } from './settings'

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

function addBudgets(first: Budget, second: Budget): Budget {
  const materials = { ...first.materials }
  for (const [key, quantity] of Object.entries(second.materials)) {
    const material = key as Material
    materials[material] = (materials[material] ?? 0) + quantity
  }

  return { total: first.total + second.total, gold: first.gold + second.gold, materials }
}

function calculatePlan(slots: TargetSlot[], options: Calculation): Plan {
  const weaponIndex = slots.findIndex((slot) => slot.kind !== options.kind)
  if (weaponIndex === -1) {
    return calculateUpgrade(slots, options)
  }
  const weapon = calculateUpgrade([slots[weaponIndex]], {
    ...options,
    kind: 'reinforce',
    onBreak: 'protect'
  })
  if (slots.length === 1) {
    return weapon
  }
  const amplification = calculateUpgrade(
    slots.filter((slot) => slot.kind === 'amplify'),
    options
  )
  const routes = [...amplification.routes]
  routes.splice(weaponIndex, 0, ...weapon.routes)
  const expected = addBudgets(amplification.expected, weapon.expected)
  const maximum =
    amplification.maximum && weapon.maximum
      ? addBudgets(amplification.maximum, weapon.maximum)
      : null

  return { expected, maximum, routes }
}

function mixedReinforcement(slots: TargetSlot[], options: Calculation) {
  const weapon = slots.filter((slot) => slot.gear === 'weapon')
  const armor = slots.filter((slot) => slot.gear === 'other')
  const safe = calculatePlan(weapon, { ...options, strategy: 'safe' })
  if (!armor.length) {
    return safe
  }
  const normal = calculateUpgrade(armor, { ...options, strategy: 'normal' })
  const expected = addBudgets(safe.expected, normal.expected)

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

export function comparePlans(slots: TargetSlot[], options: Calculation) {
  const normal = withPrices(() => calculatePlan(slots, { ...options, strategy: 'normal' }))
  const rows = [comparisonRow('일반', normal)]
  const amplifySlots = slots.filter((slot) => slot.kind === 'amplify')
  const amplify = amplifySlots.length > 0
  const weapon = slots.find((slot) => slot.gear === 'weapon')
  if (amplify) {
    const capped = amplifySlots
      .filter((slot) => slot.current < 10)
      .map((slot) => ({ ...slot, target: Math.min(slot.target, 10) }))
    if (capped.length) {
      const partial =
        amplifySlots.length !== slots.length || amplifySlots.some((slot) => slot.target > 10)
      const plan = withPrices(() => calculateUpgrade(capped, { ...options, strategy: 'safe' }))
      const method = partial ? '안전 증폭' : '안전 (+10까지)'
      rows.push(comparisonRow(method, plan, partial))
    }
  } else if (weapon && weapon.target <= 12) {
    const method = slots.length > 1 ? '무기 안전 + 방어구 일반' : '안전'
    const plan = withPrices(() => mixedReinforcement(slots, options))
    rows.push(comparisonRow(method, plan))
  }

  const optimal = withPrices(() => calculatePlan(slots, options))
  const same = rows.find(
    (row) => !row.partial && optimal && row.plan?.expected.total === optimal.expected.total
  )
  const best = amplify || !same ? comparisonRow('최적 루트', optimal) : same
  if (best !== same) {
    rows.push(best)
  }

  if (amplifySlots.some((slot) => slot.target > 10)) {
    const purify: Calculation = { ...options, onBreak: 'purify' }
    const budget =
      withPrices(() => calculatePlan(slots, purify)) ??
      withPrices(() => calculatePlan(slots, { ...purify, strategy: 'normal' }))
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

export function routeSummary(plan: Plan, slots: TargetSlot[]) {
  const groups = new Map<
    string,
    { gears: Set<string>; kind: UpgradeKind; steps: RouteSegment[]; recovery: RouteSegment[] }
  >()
  for (const [index, route] of plan.routes.entries()) {
    const { gear, kind } = slots[index]
    const label = gear === 'weapon' ? '무기' : '방어구'
    const previous = recoverySteps(route)
    const steps = routeSegments(kind === 'amplify' ? [...previous, ...route] : route)
    const recovery = kind === 'amplify' ? [] : routeSegments(previous)
    const key = JSON.stringify([kind, steps, recovery])
    const group = groups.get(key)
    if (group) {
      group.gears.add(label)
    } else {
      groups.set(key, { gears: new Set([label]), kind, steps, recovery })
    }
  }

  return [...groups].map(([key, { gears, kind, steps, recovery }]) => ({
    key,
    label: groups.size > 1 ? [...gears].join(', ') : null,
    kind,
    steps,
    recovery
  }))
}
