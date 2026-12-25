import assert from 'node:assert/strict'
import test from 'node:test'
import { parseProfessionsCatalog, professionItemIconUrl } from '@dfragon/lib/professions'

const equipment = { name: '합성 장비', requiredLevel: 1, confirmed: false }
const bracelet = { ...equipment, successBonusPercent: 1 }
const craft = { bracelet, support: { ...equipment, chancePercent: 1, outputPercent: 2 } }
const xpValues = [0, 1]
const item = {
  key: 'sample',
  name: '합성 물약',
  neopleItemId: '00000000000000000000000000000001',
  rarity: null,
  hasOfficialIcon: true,
  tradeable: false,
  npcGoldPrice: null,
  abelloExchange: null
}
const material = { itemKey: 'material', quantity: 2 }
const recipe = {
  recipeKey: 'alchemist-000000000001',
  profession: 'alchemist',
  kind: 'craft',
  name: item.name,
  category: 'craft',
  requiredLevel: 1,
  cardGrade: null,
  output: { itemKey: 'sample', quantity: 1 },
  materials: [material],
  beadMaterials: [],
  acquisition: 'default',
  recipeLearnCostGold: null,
  masteryXpRule: { type: 'product', xpValues }
}
const catalog = {
  schemaVersion: 1,
  bundleVersion: 'abcd1234',
  generatedAt: '2026-01-01',
  constants: { auctionFeeRate: 0.01, colorlessCubeItemKey: 'material' },
  items: {
    sample: item,
    material: {
      ...item,
      key: 'material',
      name: '합성 재료 A',
      neopleItemId: null,
      hasOfficialIcon: false,
      abelloExchange: { cubeCost: 1, dailyLimitPerCharacter: null, minCharacterLevel: 1 }
    }
  },
  recipes: [recipe],
  masteryTable: {
    levels: [{ level: 1, minCharLevel: 1, requiredMastery: 1, maxMastery: 2 }],
    compound: { alchemist: [{ difference: -1, successPercent: 10, xpValues }] },
    cards: [{ level: 1, rates: [10, 20], xpValues }],
    toolXp: { alchemist: [{ itemKey: 'sample', xpValues }] },
    xpInterpretationConfirmed: false,
    failureConsumption: null,
    batchLimit: 5
  },
  equipmentEffects: {
    alchemist: craft,
    doll_controller: craft,
    enchanter: {
      bracelet,
      support: { ...equipment, materialChangePercent: -1, rounding: 'truncateDeltaMinOne' }
    },
    disjointer: {
      bracelet: { ...equipment, chancePercent: 1, extraXp: 1 },
      support: { ...equipment, outputBonusPercent: 1 }
    }
  },
  disassembler: {
    levels: [{ level: 1, tuningGold: 0, fullRepairGold: 1, maxDurability: 10 }],
    initialDurability: 1,
    durabilityLossValues: [1, 2],
    xpValues,
    equipmentLevelGroups: [[1, 2]],
    lossPerItem: null
  }
}

test('전문직업 데이터의 아이템, 제조법과 숙련도 규칙을 읽는다', () => {
  const input = structuredClone(catalog)

  assert.deepEqual(parseProfessionsCatalog(input), catalog)
})

test('지원하지 않는 버전과 잘못된 날짜, 필드 형식을 거절한다', () => {
  const sparseRecipes = new Array(1)

  for (const change of [
    { schemaVersion: 2 },
    { recipes: sparseRecipes },
    { bundleVersion: 'ABCD1234' },
    { generatedAt: '2026-02-30' },
    { constants: { ...catalog.constants, auctionFeeRate: Infinity } },
    { recipes: [{ ...recipe, recipeKey: 'bad_key' }] },
    { recipes: [{ ...recipe, masteryXpRule: { type: 'product' } }] },
    { recipes: [{ ...recipe, cardGrade: 'unknown' }] },
    { recipes: [{ ...recipe, cardGrade: 'common' }] },
    { recipes: [{ ...recipe, kind: 'enchant_scroll' }] },
    { recipes: [{ ...recipe, output: null }] },
    { recipes: [{ ...recipe, materials: [{ ...material, quantity: -1 }] }] },
    { recipes: [{ ...recipe, output: { ...material, quantity: 0.5 } }] },
    { recipes: [{ ...recipe, extra: true }] },
    { masteryTable: { ...catalog.masteryTable, toolXp: { unknown: [] } } },
    { masteryTable: { ...catalog.masteryTable, failureConsumption: {} } },
    { masteryTable: { ...catalog.masteryTable, batchLimit: '5' } },
    { masteryTable: { ...catalog.masteryTable, batchLimit: 0 } },
    { masteryTable: { ...catalog.masteryTable, compound: { unknown: [] } } },
    { disassembler: { ...catalog.disassembler, xpValues: [1] } },
    { items: { ...catalog.items, sample: { ...item, neopleItemId: 'bad' } } }
  ]) {
    assert.equal(parseProfessionsCatalog({ ...catalog, ...change }), null, JSON.stringify(change))
  }

  const invalid = structuredClone(catalog)
  invalid.equipmentEffects.enchanter.support.rounding = 'up'
  assert.equal(parseProfessionsCatalog(invalid), null)
})

test('중복 제조법과 키가 맞지 않거나 존재하지 않는 아이템을 거절한다', () => {
  const missing = { itemKey: 'constructor', quantity: 1 }
  const toolXp = { alchemist: [{ itemKey: 'missing', xpValues }] }

  for (const change of [
    { recipes: [recipe, recipe] },
    { masteryTable: { ...catalog.masteryTable, toolXp } },
    { items: { ...catalog.items, sample: { ...item, key: 'other' } } },
    { constants: { ...catalog.constants, colorlessCubeItemKey: 'missing' } },
    { recipes: [{ ...recipe, output: missing }] },
    { recipes: [{ ...recipe, materials: [missing] }] },
    { recipes: [{ ...recipe, beadMaterials: [missing] }] }
  ]) {
    assert.equal(parseProfessionsCatalog({ ...catalog, ...change }), null, JSON.stringify(change))
  }
})

test('공식 아이콘과 아이템 ID가 모두 있어야 주소를 만든다', () => {
  assert.equal(
    professionItemIconUrl(item),
    'https://img-api.neople.co.kr/df/items/00000000000000000000000000000001'
  )
  assert.equal(professionItemIconUrl({ ...item, hasOfficialIcon: false }), null)
  assert.equal(professionItemIconUrl({ ...item, neopleItemId: null }), null)
  assert.equal(professionItemIconUrl({ ...item, neopleItemId: 'bad/id' }), null)
})
