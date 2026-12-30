import type { ActiveTargets, Mode, ModeState } from './Calculator'
import { MATERIAL_ITEMS, type MaterialIconItem } from './items'

export const CUBES_PER_CRYSTAL = 1000
export const OPTIMAL_SAFE_LIMIT = 7
const GOLD_INPUT = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/
const SAMPLE_BONUS = 2
const NORMAL_CHANCE = [100, 100, 100, 100, 80, 70, 60, 50, 40, 30, 25, 15, 14, 13, 12]

export type PriceInputs = Readonly<Partial<Record<string, string>>>

export function priceTextOf(item: MaterialIconItem, inputs: PriceInputs) {
  const value = inputs[item.key]
  if (value === undefined) {
    return item.defaultPrice
  }

  return value
}

function readPrice(text: string) {
  if (!GOLD_INPUT.test(text.trim())) {
    return null
  }

  const value = Number(text.replaceAll(',', ''))

  if (!Number.isSafeInteger(value) || value > Number.MAX_SAFE_INTEGER / CUBES_PER_CRYSTAL) {
    return null
  }

  return value
}

export function pricesOf(inputs: PriceInputs) {
  function price(item: MaterialIconItem) {
    return readPrice(priceTextOf(item, inputs))
  }

  const direct = price(MATERIAL_ITEMS.contradiction)
  const clearCube = price(MATERIAL_ITEMS.clearCube)
  const exchange = clearCube !== null ? clearCube * CUBES_PER_CRYSTAL : null
  const crystal =
    direct !== null && exchange !== null ? Math.min(direct, exchange) : (direct ?? exchange)

  return {
    direct,
    exchange,
    crystal,
    clearCube,
    harmony: price(MATERIAL_ITEMS.harmony),
    amplifyProtection: price(MATERIAL_ITEMS.amplifyProtection),
    purification: price(MATERIAL_ITEMS.purification),
    ryanCore: price(MATERIAL_ITEMS.ryanCore),
    equipmentProtection: price(MATERIAL_ITEMS.equipmentProtection)
  }
}

export type Prices = ReturnType<typeof pricesOf>

const defaults = pricesOf({})

type Material = Exclude<keyof Prices, 'direct' | 'exchange'>

function sampleCost(amount: number, prices: Prices, ...materials: [Material, number][]) {
  let total = amount

  for (const [key, units] of materials) {
    if (units === 0) {
      continue
    }

    const price = prices[key]
    const original = defaults[key]
    if (price === null || original === null) {
      return null
    }

    total += units * (price - original)
  }

  return Math.round(total)
}

export function ticketPricesOf(
  mode: Mode,
  active: ActiveTargets,
  inputs: PriceInputs,
  missing: boolean
) {
  const ticket = mode === '강화' ? MATERIAL_ITEMS.reinforceTicket : MATERIAL_ITEMS.amplifyTicket
  const defaultPrice = missing ? '' : ticket.defaultPrice
  const counts = new Map<number, number>()

  for (const { goal } of active?.slots ?? []) {
    counts.set(goal, (counts.get(goal) ?? 0) + 1)
  }

  const items: MaterialIconItem[] = []
  let amount: number | null = 0

  for (const [goal, count] of counts) {
    const item = {
      ...ticket,
      key: `${ticket.key}:${goal}`,
      name: `+${goal} ${ticket.name}`,
      defaultPrice
    }
    items.push(item)
    const price = readPrice(priceTextOf(item, inputs))
    if (price === null) {
      amount = null
    } else if (amount !== null) {
      amount += price * count
    }
  }

  return { items, amount }
}

export function amplifyCosts(active: ActiveTargets, prices: Prices) {
  const count = active?.count ?? 0
  const aboveTen = active?.slots.filter((slot) => slot.goal > 10).length ?? 0
  const normal = active?.slots.filter((slot) => slot.goal > OPTIMAL_SAFE_LIMIT).length ?? 0
  const safe = active?.slots.filter((slot) => slot.current < OPTIMAL_SAFE_LIMIT).length ?? 0

  return {
    normal: sampleCost(
      83_400_000 * count,
      prices,
      ['crystal', 126 * count],
      ['amplifyProtection', aboveTen]
    ),
    safe: sampleCost(28_600_000 * count, prices, ['harmony', 84 * count]),
    optimal: sampleCost(
      69_500_000 * count,
      prices,
      ['crystal', 126 * normal],
      ['harmony', 84 * safe],
      ['amplifyProtection', aboveTen]
    ),
    budget: sampleCost(
      45_700_000 * count,
      prices,
      ['crystal', 126 * count],
      ['purification', aboveTen]
    ),
    normalCount: normal,
    safeCount: safe
  }
}

function normalWeight(slot: ModeState, bonus: number) {
  const chance = NORMAL_CHANCE[slot.goal - 1]
  const adjusted = Math.min(100, chance + bonus)

  return Math.min(100, chance + SAMPLE_BONUS) / adjusted
}

export function reinforceCosts(active: ActiveTargets, prices: Prices, bonus: number) {
  const slots = active?.slots ?? []
  const weapon = active?.weapon
  let armorWeight = 0
  let protectionWeight = 0

  for (const slot of slots) {
    if (slot.kind === '방어구') {
      const weight = normalWeight(slot, bonus)
      armorWeight += weight
      if (slot.goal > 10) {
        protectionWeight += weight
      }
    }
  }

  const weaponWeight = weapon ? normalWeight(weapon, bonus) : 0
  const normalWeightTotal = armorWeight + weaponWeight
  const normal = sampleCost(
    95_600_000 * weaponWeight + 84_000_000 * armorWeight,
    prices,
    ['clearCube', 360 * normalWeightTotal],
    ['equipmentProtection', protectionWeight + (weapon && weapon.goal > 12 ? weaponWeight : 0)]
  )
  const mixed = sampleCost(
    83_200_000 + 84_000_000 * armorWeight,
    prices,
    ['ryanCore', 84],
    ['clearCube', 360 * armorWeight],
    ['equipmentProtection', protectionWeight]
  )
  const cubeCount = active?.safeWeapon ? 360 * armorWeight : 360 * normalWeightTotal

  return {
    normal,
    mixed,
    cubeCount,
    ceiling: sampleCost(146_000_000, prices, ['ryanCore', 168])
  }
}
