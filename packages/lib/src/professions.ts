import { isFiniteNumber, isNonblankString, isRecord } from './utils/shape-check.js'

export const PROFESSION_KINDS = ['alchemist', 'doll_controller', 'enchanter'] as const
export const PROFESSION_RECIPE_KINDS = ['craft', 'enchant_scroll'] as const
export const PROFESSION_RECIPE_CATEGORIES = ['craft', 'conversion', 'scroll'] as const
export const PROFESSION_CARD_GRADES = [
  'common',
  'uncommon',
  'rare',
  'unique',
  'legendary',
  'epic'
] as const
export const PROFESSION_RECIPE_KEY_PATTERN = /^[a-z0-9-]{1,256}$/
export const PROFESSION_ITEM_KEY_PATTERN = /^[a-z0-9-]+$/
export const NEOPLE_ITEM_ID_PATTERN = /^[0-9a-f]{32}$/
const BUNDLE_VERSION_PATTERN = /^[0-9a-f]{8}$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export type ProfessionKind = (typeof PROFESSION_KINDS)[number]
export type ProfessionRecipeKind = (typeof PROFESSION_RECIPE_KINDS)[number]
export type ProfessionRecipeCategory = (typeof PROFESSION_RECIPE_CATEGORIES)[number]
export type ProfessionCardGrade = (typeof PROFESSION_CARD_GRADES)[number]

type Check<T> = (value: unknown) => value is T
type Checked<T> = T extends Check<infer Value> ? Value : never

function shape<T extends Record<string, Check<unknown>>>(fields: T) {
  const entries = Object.entries(fields)

  return (value: unknown): value is { [K in keyof T]: Checked<T[K]> } =>
    isRecord(value) &&
    Object.keys(value).length === entries.length &&
    entries.every(([key, check]) => Object.hasOwn(value, key) && check(value[key]))
}

function arrayOf<T>(check: Check<T>): Check<T[]> {
  return (value): value is T[] => {
    if (!Array.isArray(value)) {
      return false
    }

    for (const item of value) {
      if (!check(item)) {
        return false
      }
    }

    return true
  }
}

function nullable<T>(check: Check<T>): Check<T | null> {
  return (value): value is T | null => value === null || check(value)
}

function oneOf<const T extends string>(options: readonly T[]): Check<T> {
  return (value): value is T => options.some((option) => option === value)
}

function matches(pattern: RegExp): Check<string> {
  return (value): value is string => typeof value === 'string' && pattern.test(value)
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return false
  }

  const date = new Date(value)

  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
}

function isPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isFiniteNumber(value[0]) &&
    isFiniteNumber(value[1])
  )
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'

function isPositiveInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isSafeInteger(value) && value > 0
}

const isItemKey = matches(PROFESSION_ITEM_KEY_PATTERN)
const isNeopleItemId = matches(NEOPLE_ITEM_ID_PATTERN)
const isItem = shape({
  key: isItemKey,
  name: isNonblankString,
  neopleItemId: nullable(isNeopleItemId),
  rarity: nullable(isNonblankString),
  hasOfficialIcon: isBoolean,
  tradeable: isBoolean,
  npcGoldPrice: nullable(isFiniteNumber),
  abelloExchange: nullable(
    shape({
      cubeCost: isFiniteNumber,
      dailyLimitPerCharacter: nullable(isFiniteNumber),
      minCharacterLevel: nullable(isFiniteNumber)
    })
  )
})
export type ProfessionCatalogItem = Checked<typeof isItem>

function isItems(value: unknown): value is Record<string, ProfessionCatalogItem> {
  return (
    isRecord(value) &&
    Object.entries(value).every(([key, item]) => isItem(item) && item.key === key)
  )
}

const isQuantity = shape({ itemKey: isItemKey, quantity: isPositiveInteger })
const isLevelRule = shape({ type: oneOf(['level']) })
const isCardRule = shape({ type: oneOf(['card']) })
const isProductRule = shape({ type: oneOf(['product']), xpValues: isPair })
const isRecipe = shape({
  recipeKey: matches(PROFESSION_RECIPE_KEY_PATTERN),
  profession: oneOf(PROFESSION_KINDS),
  kind: oneOf(PROFESSION_RECIPE_KINDS),
  name: isNonblankString,
  category: oneOf(PROFESSION_RECIPE_CATEGORIES),
  requiredLevel: isPositiveInteger,
  cardGrade: nullable(oneOf(PROFESSION_CARD_GRADES)),
  output: nullable(isQuantity),
  materials: arrayOf(isQuantity),
  beadMaterials: arrayOf(isQuantity),
  acquisition: oneOf(['default', 'npc_shop']),
  recipeLearnCostGold: nullable(isFiniteNumber),
  masteryXpRule: (value: unknown) => isLevelRule(value) || isCardRule(value) || isProductRule(value)
})
export type ProfessionCatalogRecipe = Checked<typeof isRecipe>

const isProfession = oneOf(PROFESSION_KINDS)
const isCompoundRows = arrayOf(
  shape({ difference: isFiniteNumber, successPercent: isFiniteNumber, xpValues: isPair })
)
const isToolRows = arrayOf(shape({ itemKey: isItemKey, xpValues: isPair }))

function byProfession<T>(check: Check<T>): Check<Partial<Record<ProfessionKind, T>>> {
  return (value): value is Partial<Record<ProfessionKind, T>> =>
    isRecord(value) &&
    Object.entries(value).every(([key, rows]) => isProfession(key) && check(rows))
}

const isMasteryTable = shape({
  levels: arrayOf(
    shape({
      level: isFiniteNumber,
      minCharLevel: isFiniteNumber,
      requiredMastery: isFiniteNumber,
      maxMastery: isFiniteNumber
    })
  ),
  compound: byProfession(isCompoundRows),
  cards: arrayOf(
    shape({ level: isFiniteNumber, rates: arrayOf(isFiniteNumber), xpValues: isPair })
  ),
  toolXp: byProfession(isToolRows),
  xpInterpretationConfirmed: isBoolean,
  failureConsumption: (value: unknown): value is null => value === null,
  batchLimit: nullable(isPositiveInteger)
})

const equipment = { name: isNonblankString, requiredLevel: isPositiveInteger, confirmed: isBoolean }
const isBracelet = shape({ ...equipment, successBonusPercent: isFiniteNumber })
const isCraftEquipment = shape({
  bracelet: isBracelet,
  support: shape({ ...equipment, chancePercent: isFiniteNumber, outputPercent: isFiniteNumber })
})
const isEquipmentEffects = shape({
  alchemist: isCraftEquipment,
  doll_controller: isCraftEquipment,
  enchanter: shape({
    bracelet: isBracelet,
    support: shape({
      ...equipment,
      materialChangePercent: isFiniteNumber,
      rounding: nullable(oneOf(['floor', 'round', 'ceil', 'truncateDeltaMinOne']))
    })
  }),
  disjointer: shape({
    bracelet: shape({ ...equipment, chancePercent: isFiniteNumber, extraXp: isFiniteNumber }),
    support: shape({ ...equipment, outputBonusPercent: isFiniteNumber })
  })
})

const isDisassembler = shape({
  levels: arrayOf(
    shape({
      level: isFiniteNumber,
      tuningGold: isFiniteNumber,
      fullRepairGold: isFiniteNumber,
      maxDurability: isFiniteNumber
    })
  ),
  initialDurability: isFiniteNumber,
  durabilityLossValues: isPair,
  xpValues: isPair,
  equipmentLevelGroups: arrayOf(isPair),
  lossPerItem: nullable(isFiniteNumber)
})

const isCatalog = shape({
  schemaVersion: (value: unknown): value is 1 => value === 1,
  bundleVersion: matches(BUNDLE_VERSION_PATTERN),
  generatedAt: isDate,
  constants: shape({ auctionFeeRate: isFiniteNumber, colorlessCubeItemKey: isItemKey }),
  items: isItems,
  recipes: arrayOf(isRecipe),
  masteryTable: isMasteryTable,
  equipmentEffects: isEquipmentEffects,
  disassembler: isDisassembler
})
export type ProfessionsCatalog = Checked<typeof isCatalog>

function hasValidRecipeFields(recipe: ProfessionCatalogRecipe): boolean {
  if (recipe.kind === 'enchant_scroll') {
    return (
      recipe.profession === 'enchanter' &&
      recipe.category === 'scroll' &&
      recipe.cardGrade !== null &&
      recipe.output === null &&
      recipe.masteryXpRule.type === 'card'
    )
  }

  return (
    recipe.category !== 'scroll' &&
    recipe.cardGrade === null &&
    recipe.output !== null &&
    recipe.masteryXpRule.type !== 'card'
  )
}

export function parseProfessionsCatalog(value: unknown): ProfessionsCatalog | null {
  if (!isCatalog(value) || !Object.hasOwn(value.items, value.constants.colorlessCubeItemKey)) {
    return null
  }

  const keys = new Set<string>()
  const hasItem = ({ itemKey }: { itemKey: string }) => Object.hasOwn(value.items, itemKey)

  for (const recipe of value.recipes) {
    if (
      keys.has(recipe.recipeKey) ||
      !hasValidRecipeFields(recipe) ||
      (recipe.output !== null && !hasItem(recipe.output)) ||
      !recipe.materials.every(hasItem) ||
      !recipe.beadMaterials.every(hasItem)
    ) {
      return null
    }

    keys.add(recipe.recipeKey)
  }

  if (!Object.values(value.masteryTable.toolXp).every((rows) => rows.every(hasItem))) {
    return null
  }

  return value
}

export function professionItemIconUrl({
  neopleItemId,
  hasOfficialIcon
}: Pick<ProfessionCatalogItem, 'neopleItemId' | 'hasOfficialIcon'>): string | null {
  if (!hasOfficialIcon || !isNeopleItemId(neopleItemId)) {
    return null
  }

  return `https://img-api.neople.co.kr/df/items/${neopleItemId}`
}
