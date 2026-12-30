import {
  type Cost,
  type Gear,
  MAX_SLOTS,
  type Material,
  type Method,
  normalCost,
  normalRule,
  safeRule,
  type Slot,
  type UpgradeKind,
  validSlot
} from './rules'
import type { EventRules } from './settings'

type Prices = Partial<Record<Material, number | null>>
export type TicketConditions = {
  eligible: boolean
  chance: number
  failureLevel: number | null
}
export type Calculation = {
  kind: UpgradeKind
  strategy: Method | 'optimal'
  prices: Prices
  onBreak?: 'protect' | 'purify' | 'replace'
  reinforceBonus?: { costume?: boolean; secret?: boolean; title?: boolean }
  amplifyRush?: EventRules
}
export type Budget = {
  gold: number
  total: number
  materials: Partial<Record<Material, number>>
}
export type Passage = {
  target: number
  method: Method
  chances: number[]
  attempt: Budget
  failure: Budget
  recovery: Passage[]
  expected: Budget
  maximum: Budget | null
}

function amount(value: number | null | undefined, field: string) {
  if (value == null || !Number.isFinite(value) || value < 0) {
    throw new RangeError(field)
  }

  return value
}

function percent(value: number) {
  if (amount(value, 'percent') > 100) {
    throw new RangeError('percent')
  }

  return value
}

function empty(): Budget {
  return { gold: 0, total: 0, materials: {} }
}

export const CUBES_PER_CRYSTAL = 1000

export function contradictionPrice(prices: Prices) {
  const direct = prices.contradiction != null ? amount(prices.contradiction, 'contradiction') : null
  const fromCubes =
    prices.clearCube != null ? amount(prices.clearCube, 'clearCube') * CUBES_PER_CRYSTAL : null
  if (direct === null && fromCubes === null) {
    return { direct, fromCubes, unitPrice: null, source: null }
  }

  if (fromCubes !== null && (direct === null || fromCubes < direct)) {
    return { direct, fromCubes, unitPrice: fromCubes, source: 'clearCube' as const }
  }
  const source: 'equal' | 'direct' = direct === fromCubes ? 'equal' : 'direct'

  return { direct, fromCubes, unitPrice: direct, source }
}

function expense(options: Calculation, material: Material, cost: Cost): Budget {
  const gold = amount(cost.gold, 'gold')
  const count = amount(cost.quantity, 'quantity')
  if (material === 'contradiction') {
    const quote = contradictionPrice(options.prices)
    const price = amount(quote.unitPrice, material)
    const materials =
      quote.source === 'clearCube'
        ? { clearCube: count * CUBES_PER_CRYSTAL }
        : { contradiction: count }

    return { gold, total: gold + count * price, materials }
  }
  const price = amount(options.prices[material], material)

  return { gold, total: gold + count * price, materials: { [material]: count } }
}

function add(sum: Budget, value: Budget, count = 1) {
  sum.gold += value.gold * count
  sum.total += value.total * count
  for (const [key, quantity] of Object.entries(value.materials)) {
    const material = key as Material
    sum.materials[material] = (sum.materials[material] ?? 0) + quantity * count
  }
}

function destruction(options: Calculation) {
  const cost = { gold: 0, quantity: 1 }
  if (options.onBreak === 'protect') {
    const item = options.kind === 'amplify' ? 'amplifyProtection' : 'reinforceProtection'

    return expense(options, item, cost)
  }

  if (options.kind === 'amplify' && options.onBreak === 'purify') {
    return expense(options, 'purifier', cost)
  }

  if (options.kind === 'reinforce' && options.onBreak === 'replace') {
    return expense(options, 'replacement', cost)
  }
  throw new RangeError('onBreak')
}

function rush(options: Calculation) {
  if (options.kind === 'amplify') {
    return options.amplifyRush
  }

  return undefined
}

function discounted(cost: Cost, options: Calculation, method: Method, target: number) {
  const discount = percent(rush(options)?.discountPercent[method]?.[target] ?? 0)

  return { gold: (amount(cost.gold, 'gold') * (100 - discount)) / 100, quantity: cost.quantity }
}

function cumulativeChances(initial: number, increment: number) {
  if (!increment) {
    return [Math.min(100, initial)]
  }
  const chances = []
  for (let chance = initial; chance < 100; chance += increment) {
    chances.push(chance)
  }
  chances.push(100)

  return chances
}

function normalChances(options: Calculation, gear: Gear, target: number, base: number) {
  const bonus = options.reinforceBonus
  const points =
    options.kind === 'reinforce'
      ? [bonus?.costume, bonus?.secret, bonus?.title].filter((enabled) => enabled === true).length
      : percent(rush(options)?.chancePoints.normal?.[target] ?? 0)
  const cumulative =
    options.kind === 'reinforce' && gear === 'weapon' && (target === 11 || target === 12)

  return cumulativeChances(base + points, cumulative ? 1 : 0)
}

// 마지막 확률부터 역순으로 E = 1 + (1-p) × E(next)를 푼다. 마지막 상태는 성공할 때까지 반복한다.
function expectedTries(chances: number[]) {
  let count = 100 / chances[chances.length - 1]
  for (let i = chances.length - 2; i >= 0; i--) {
    count = 1 + (1 - chances[i] / 100) * count
  }

  return count
}

function passage(
  target: number,
  method: Method,
  chances: number[],
  attempt: Budget,
  failure: Budget,
  recovery: Passage[]
): Passage {
  const tries = expectedTries(chances)
  const expected = empty()
  add(expected, attempt, tries)
  add(expected, failure, tries - 1)
  for (const step of recovery) {
    add(expected, step.expected, tries - 1)
  }
  const maximum = chances.at(-1) === 100 ? empty() : null
  if (maximum) {
    add(maximum, attempt, chances.length)
    add(maximum, failure, chances.length - 1)
    for (const step of recovery) {
      if (!step.maximum) {
        return { target, method, chances, attempt, failure, recovery, expected, maximum: null }
      }
      add(maximum, step.maximum, chances.length - 1)
    }
  }

  return { target, method, chances, attempt, failure, recovery, expected, maximum }
}

function safePassage(options: Calculation, gear: Gear, target: number) {
  const rule = safeRule(options.kind, gear, target)
  if (!rule) {
    return null
  }
  const points = percent(rush(options)?.chancePoints.safe?.[target] ?? 0)
  const chances = cumulativeChances(rule.chance + points, rule.increment)
  const material = options.kind === 'amplify' ? 'harmony' : 'ryanCore'
  const attempt = expense(options, material, discounted(rule, options, 'safe', target))

  return passage(target, 'safe', chances, attempt, empty(), [])
}

function planner(options: Calculation) {
  const cache: Record<Gear, Map<number, Passage>> = { weapon: new Map(), other: new Map() }
  function normal(gear: Gear, target: number) {
    const cost = normalCost(options.kind, gear, target)
    const rule = normalRule(options.kind, gear, target)
    const chances = normalChances(options, gear, target, rule.chance)
    const material = options.kind === 'amplify' ? 'contradiction' : 'clearCube'
    const attempt = expense(options, material, discounted(cost, options, 'normal', target))
    if (chances[0] === 100) {
      return passage(target, 'normal', chances, attempt, empty(), [])
    }
    const from = rule.failure === 'break' ? 0 : rule.failure
    const failure = rule.failure === 'break' ? destruction(options) : empty()
    const recovery = range({ gear, current: from, target: target - 1 })

    return passage(target, 'normal', chances, attempt, failure, recovery)
  }

  function choose(gear: Gear, target: number) {
    if (options.strategy === 'normal') {
      return normal(gear, target)
    }
    const safe = safePassage(options, gear, target)
    if (options.strategy === 'safe') {
      if (!safe) {
        throw new RangeError(`safe:${gear}:${target}`)
      }

      return safe
    }
    // 실패 후 선택한 방식의 성공률만 오르므로 같은 단계에서 방식을 바꿔도 평균 비용이 줄지 않는다.
    const regular = normal(gear, target)
    if (safe && safe.expected.total < regular.expected.total) {
      return safe
    }

    return regular
  }

  function range({ gear, current, target }: Slot): Passage[] {
    const steps = []
    for (let level = current + 1; level <= target; level++) {
      const step = cache[gear].get(level) ?? choose(gear, level)
      cache[gear].set(level, step)
      steps.push(step)
    }

    return steps
  }

  return range
}

export function calculateUpgrade(slots: readonly Slot[], options: Calculation) {
  if (!slots.length || slots.length > MAX_SLOTS || !slots.every(validSlot)) {
    throw new RangeError('slots')
  }
  const routes = slots.map(planner(options))
  const expected = empty()
  let maximum: Budget | null = empty()
  for (const route of routes) {
    for (const step of route) {
      add(expected, step.expected)
      if (maximum && step.maximum) {
        add(maximum, step.maximum)
      } else {
        maximum = null
      }
    }
  }

  return { routes, expected, maximum }
}

export function compareTicket(
  slot: Slot,
  options: Calculation,
  level: number,
  price: number,
  conditions: TicketConditions
) {
  const { eligible, chance, failureLevel } = conditions
  if (
    !validSlot(slot) ||
    eligible !== true ||
    percent(chance) === 0 ||
    !Number.isInteger(level) ||
    level <= slot.current ||
    level > slot.target
  ) {
    throw new RangeError('ticket')
  }

  if (
    failureLevel !== null
      ? !Number.isInteger(failureLevel) || failureLevel < 0 || failureLevel > slot.current
      : chance !== 100
  ) {
    throw new RangeError('failureLevel')
  }
  const avoided = calculateUpgrade([{ ...slot, target: level }], options).expected.total
  const recovery =
    chance < 100 && failureLevel !== null && failureLevel < slot.current
      ? calculateUpgrade(
          [{ gear: slot.gear, current: failureLevel, target: slot.current }],
          options
        ).expected.total
      : 0
  const breakEven = (chance * avoided - (100 - chance) * recovery) / 100
  const saving = breakEven - amount(price, 'ticketPrice')

  return { breakEven, saving }
}
