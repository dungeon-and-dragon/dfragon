import type { ProfessionCatalogItem, ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import type { RecipeIndex } from './recipes'

export type ProfessionPrice = {
  status: 'ok' | 'unavailable' | 'no_listing'
  unitPrice: number | null
  checkedAt: string
}

export type CraftOptions = {
  prices: Record<string, ProfessionPrice>
  manualPricesByItemKey?: Record<string, number>
  ownedByItemKey?: Record<string, number>
  craftOverridesByItemKey?: Record<string, 'craft' | 'buy' | 'auto'>
  useSpecialtyEquipment?: boolean
  useAbelloExchange?: boolean
  targetQuantity?: number
  craftCount?: number
  cardPrice?: number
  orbSellPrice?: number
}

type Gold = number | null
type Ledger = { stock: Map<string, number>; exchanged: Map<string, number> }
type Purchase = {
  source: 'manual' | 'auction' | 'npc' | 'abello'
  unitPrice: Gold
  cost: Gold
  exchangeQuantity: number
  excessQuantity: number
}

export type MaterialCost = {
  item: ProfessionCatalogItem
  quantity: number
  purchase: Purchase
  craftCost: Gold
  craftCount: number
  canCraft: boolean
  method: 'buy' | 'craft'
  cost: Gold
  children: MaterialCost[]
}

function sum(values: Gold[]): Gold {
  let total = 0

  for (const value of values) {
    if (value === null) {
      return null
    }

    total += value
  }

  return total
}

function auctionPrice(key: string, options: CraftOptions) {
  const price = options.prices[key]

  if (price?.status === 'ok') {
    return price.unitPrice
  }

  return null
}

function directPrice(item: ProfessionCatalogItem, options: CraftOptions) {
  const manual = options.manualPricesByItemKey?.[item.key]

  if (manual != null) {
    return { source: 'manual', unitPrice: manual } as const
  }

  const auction = auctionPrice(item.key, options)

  if (item.npcGoldPrice !== null && (auction === null || item.npcGoldPrice < auction)) {
    return { source: 'npc', unitPrice: item.npcGoldPrice } as const
  }

  return { source: 'auction', unitPrice: auction } as const
}

function purchaseCost(
  item: ProfessionCatalogItem,
  quantity: number,
  options: CraftOptions,
  cubePrice: Gold,
  used: number
): Purchase {
  const { source, unitPrice } = directPrice(item, options)
  const exchange = item.abelloExchange

  if (options.useAbelloExchange && source !== 'manual' && exchange && cubePrice !== null) {
    const rate = cubePrice * exchange.cubeCost

    if (unitPrice === null || rate < unitPrice) {
      const limit = exchange.dailyLimitPerCharacter
      const exchangeQuantity =
        limit !== null ? Math.min(quantity, Math.max(0, limit - used)) : quantity
      const excessQuantity = quantity - exchangeQuantity
      const auction = auctionPrice(item.key, options)
      const cost =
        excessQuantity && auction === null
          ? null
          : exchangeQuantity * rate + excessQuantity * (auction ?? 0)

      return { source: 'abello', unitPrice: rate, cost, exchangeQuantity, excessQuantity }
    }
  }

  const cost = unitPrice !== null ? unitPrice * quantity : null

  return {
    source,
    unitPrice,
    cost,
    exchangeQuantity: 0,
    excessQuantity: 0
  }
}

export function calculateRecipe(
  { catalog, materialCrafts }: RecipeIndex,
  recipe: ProfessionCatalogRecipe,
  options: CraftOptions
) {
  const { constants, items, equipmentEffects } = catalog
  const cubePrice = directPrice(items[constants.colorlessCubeItemKey], options).unitPrice
  const visitedItemKeys = new Set<string>()

  if (recipe.output) {
    visitedItemKeys.add(recipe.output.itemKey)
  }

  function outputPerCraft(current: ProfessionCatalogRecipe) {
    const quantity = current.output?.quantity ?? 1

    if (!options.useSpecialtyEquipment || current.profession === 'enchanter') {
      return quantity
    }

    const support = equipmentEffects[current.profession].support

    const extra = support.outputPercent / 100 - 1

    return quantity * (1 + (support.chancePercent / 100) * extra)
  }

  function materialsFor(
    current: ProfessionCatalogRecipe,
    count: number,
    ledger: Ledger,
    bead = false
  ) {
    const book = equipmentEffects.enchanter.support
    const reduce =
      !bead &&
      options.useSpecialtyEquipment &&
      current.profession === 'enchanter' &&
      book.rounding === 'truncateDeltaMinOne'
    const materials = bead ? current.beadMaterials : current.materials

    return materials.map(({ itemKey, quantity }) => {
      const perCraft = reduce
        ? Math.max(1, quantity + Math.trunc((quantity * book.materialChangePercent) / 100))
        : quantity

      return resolveMaterial(items[itemKey], perCraft * count, ledger)
    })
  }

  function resolveMaterial(
    item: ProfessionCatalogItem,
    needed: number,
    ledger: Ledger
  ): MaterialCost {
    const key = item.key
    const stock = ledger.stock.get(key) ?? 0
    const quantity = Math.max(0, needed - stock)
    ledger.stock.set(key, Math.max(0, stock - needed))
    const used = ledger.exchanged.get(key) ?? 0
    const purchase = purchaseCost(item, quantity, options, cubePrice, used)
    const choices = visitedItemKeys.has(key) ? [] : materialCrafts(key)
    let best: { cost: Gold; count: number; children: MaterialCost[]; ledger: Ledger } | undefined

    if (quantity > 0 && choices.length) {
      visitedItemKeys.add(key)

      for (const choice of choices) {
        // 비교만 한 경로에서는 보유 재료와 일일 교환 한도를 쓰지 않는다.
        const trialStock = new Map(ledger.stock)
        const exchanged = new Map(ledger.exchanged)
        const trial = { stock: trialStock, exchanged }
        const output = outputPerCraft(choice)
        const count = Math.ceil(quantity / output)
        const children = [
          ...materialsFor(choice, count, trial),
          ...materialsFor(choice, count, trial, true)
        ]
        const cost = sum(children.map((child) => child.cost))

        if (!best || (cost !== null && (best.cost === null || cost < best.cost))) {
          trial.stock.set(key, Math.floor(count * output - quantity))
          best = { cost, count, children, ledger: trial }
        }
      }

      visitedItemKeys.delete(key)
    }

    const override = options.craftOverridesByItemKey?.[key] ?? 'buy'
    const craftCost = best?.cost ?? null
    const cheaper = craftCost !== null && (purchase.cost === null || craftCost < purchase.cost)
    const craftCount = best?.count ?? 0
    const canCraft = choices.length > 0
    const base = {
      item,
      quantity: needed,
      purchase,
      craftCost,
      craftCount,
      canCraft
    }

    if (best && (override === 'craft' || (override === 'auto' && cheaper))) {
      Object.assign(ledger, best.ledger)

      return { ...base, method: 'craft', cost: craftCost, children: best.children }
    }

    if (purchase.exchangeQuantity) {
      ledger.exchanged.set(key, used + purchase.exchangeQuantity)
    }

    const cost = quantity === 0 ? 0 : purchase.cost

    return { ...base, method: 'buy', cost, children: [] }
  }

  const expectedOutputQuantity = outputPerCraft(recipe)
  const count =
    options.targetQuantity !== undefined
      ? Math.ceil(options.targetQuantity / expectedOutputQuantity)
      : (options.craftCount ?? 1)
  const totalOutput = expectedOutputQuantity * count
  const scroll = recipe.kind === 'enchant_scroll'
  const cardCost = scroll ? (options.cardPrice ?? 0) * count : 0

  function calculateMaterials(owned: Record<string, number>) {
    const stock = new Map(Object.entries(owned))
    const exchanged = new Map<string, number>()
    const ledger = { stock, exchanged }
    const materials = materialsFor(recipe, count, ledger)
    const beadMaterials = materialsFor(recipe, count, ledger, true)
    const materialCost = sum(materials.map((part) => part.cost))
    const beadCost = sum(beadMaterials.map((part) => part.cost))
    const directCost = sum([materialCost, cardCost])
    const craftCost = sum([directCost, beadCost])

    return {
      materials,
      beadMaterials,
      materialCost,
      beadCost,
      directCost,
      craftCost
    }
  }

  const result = calculateMaterials({})
  const { craftCost } = result
  const additionalCost = options.ownedByItemKey
    ? calculateMaterials(options.ownedByItemKey).craftCost
    : craftCost
  const outputKey = recipe.output?.itemKey
  const salePrice = outputKey
    ? (options.manualPricesByItemKey?.[outputKey] ?? auctionPrice(outputKey, options))
    : (options.orbSellPrice ?? null)
  const grossRevenue = salePrice !== null ? salePrice * totalOutput : null
  const netRevenue =
    grossRevenue !== null ? Math.floor(grossRevenue * (1 - constants.auctionFeeRate)) : null
  const unitCost = craftCost !== null ? craftCost / totalOutput : null
  const profit = netRevenue !== null && craftCost !== null ? netRevenue - craftCost : null
  const savings = grossRevenue !== null && craftCost !== null ? grossRevenue - craftCost : null

  return {
    ...result,
    additionalCost,
    count,
    expectedOutputQuantity,
    totalOutput,
    salePrice,
    netRevenue,
    unitCost,
    profit,
    savings
  }
}

export type RecipeCost = ReturnType<typeof calculateRecipe>
