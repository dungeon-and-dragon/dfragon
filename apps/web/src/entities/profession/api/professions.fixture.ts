import type {
  ProfessionCatalogItem,
  ProfessionCatalogRecipe,
  ProfessionsCatalog
} from '@dfragon/lib/professions'
import type { ProfessionPrice } from '#entities/profession/lib/calculate'

const syntheticId = 'a'.repeat(32)

function item(
  key: string,
  name: string,
  fields: Partial<ProfessionCatalogItem> = {}
): ProfessionCatalogItem {
  return {
    key,
    name,
    neopleItemId: syntheticId,
    rarity: null,
    hasOfficialIcon: false,
    tradeable: true,
    npcGoldPrice: null,
    abelloExchange: null,
    ...fields
  }
}

const catalogItems = [
  item('cube', '무색 조각'),
  item('flower', '달빛 꽃잎', {
    abelloExchange: { cubeCost: 2, dailyLimitPerCharacter: 100, minCharacterLevel: null }
  }),
  item('mixture', '달빛 가루'),
  item('solvent', '맑은 용액', { tradeable: false, npcGoldPrice: 5 }),
  item('potion', '달빛 물약'),
  item('crystal', '푸른 결정'),
  item('doll', '작은 인형'),
  item('thread', '은빛 실'),
  item('dust', '보주 가루')
]

const items = Object.fromEntries(catalogItems.map((entry) => [entry.key, entry]))

export const mixture: ProfessionCatalogRecipe = {
  recipeKey: 'mix',
  name: '달빛 가루',
  profession: 'alchemist',
  kind: 'craft',
  category: 'craft',
  requiredLevel: 1,
  cardGrade: null,
  output: { itemKey: 'mixture', quantity: 1 },
  materials: [{ itemKey: 'flower', quantity: 2 }],
  beadMaterials: [],
  acquisition: 'default',
  recipeLearnCostGold: null,
  masteryXpRule: { type: 'level' }
}

export const potion: ProfessionCatalogRecipe = {
  ...mixture,
  recipeKey: 'potion',
  name: '달빛 물약',
  requiredLevel: 3,
  output: { itemKey: 'potion', quantity: 1 },
  materials: [
    { itemKey: 'mixture', quantity: 3 },
    { itemKey: 'solvent', quantity: 1 }
  ]
}

export const crystal: ProfessionCatalogRecipe = {
  ...mixture,
  recipeKey: 'crystal',
  name: '푸른 결정 변환',
  category: 'conversion',
  output: { itemKey: 'crystal', quantity: 1 }
}

export const doll: ProfessionCatalogRecipe = {
  ...mixture,
  recipeKey: 'doll',
  profession: 'doll_controller',
  name: '작은 인형',
  output: { itemKey: 'doll', quantity: 1 },
  materials: [
    { itemKey: 'thread', quantity: 1 },
    { itemKey: 'mixture', quantity: 1 }
  ]
}

export const scroll: ProfessionCatalogRecipe = {
  ...mixture,
  recipeKey: 'scroll',
  profession: 'enchanter',
  kind: 'enchant_scroll',
  name: '레어 주문서',
  category: 'scroll',
  output: null,
  cardGrade: 'rare',
  masteryXpRule: { type: 'card' },
  materials: [{ itemKey: 'flower', quantity: 15 }],
  beadMaterials: [{ itemKey: 'dust', quantity: 10 }]
}

const equipment = { name: '전용 장비', requiredLevel: 9, confirmed: true }
const bracelet = { ...equipment, successBonusPercent: 0 }
const craft = { bracelet, support: { ...equipment, chancePercent: 5, outputPercent: 200 } }

export const catalog: ProfessionsCatalog = {
  schemaVersion: 1,
  bundleVersion: 'abcdefab',
  generatedAt: '2026-01-01',
  constants: { auctionFeeRate: 0.03, colorlessCubeItemKey: 'cube' },
  items,
  recipes: [mixture, potion, crystal, doll, scroll],
  masteryTable: {
    levels: [],
    compound: {},
    cards: [],
    toolXp: {},
    xpInterpretationConfirmed: false,
    failureConsumption: null,
    batchLimit: null
  },
  equipmentEffects: {
    alchemist: craft,
    doll_controller: craft,
    enchanter: {
      bracelet,
      support: { ...equipment, materialChangePercent: -10, rounding: 'truncateDeltaMinOne' }
    },
    disjointer: {
      bracelet: { ...equipment, chancePercent: 0, extraXp: 0 },
      support: { ...equipment, outputBonusPercent: 0 }
    }
  },
  disassembler: {
    levels: [],
    initialDurability: 1,
    durabilityLossValues: [1, 1],
    xpValues: [0, 0],
    equipmentLevelGroups: [],
    lossPerItem: null
  }
}

export const recipeKeys = ['potion', 'crystal', 'doll', 'scroll']
export function quote(
  unitPrice: number | null,
  status: ProfessionPrice['status'] = 'ok'
): ProfessionPrice {
  return { unitPrice, status, checkedAt: '2026-01-01T03:00:00Z' }
}

export const prices: Record<string, ProfessionPrice> = Object.fromEntries([
  ['cube', quote(10)],
  ['flower', quote(50)],
  ['mixture', quote(150)],
  ['potion', quote(501)],
  ['crystal', quote(null, 'no_listing')],
  ['thread', quote(null, 'unavailable')],
  ['doll', quote(90)],
  ['dust', quote(20)]
])
