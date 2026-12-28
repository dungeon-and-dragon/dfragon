import { expect, it } from 'vitest'
import {
  catalog,
  crystal,
  doll,
  mixture,
  potion,
  prices,
  quote,
  scroll
} from '#entities/profession/api/professions.fixture'
import { calculateRecipe } from './calculate'
import { indexCrafts, priceItemKeys } from './recipes'

const index = indexCrafts(catalog)

it('큐브 변환을 직접 계산해도 재료 큐브의 다른 제작법과 시세까지 따라가지 않는다', () => {
  const items = {
    ...catalog.items,
    mixture: { ...catalog.items.mixture, name: '흰색 큐브 조각' },
    potion: { ...catalog.items.potion, name: '적색 큐브 조각' }
  }
  const conversion = { ...potion, category: 'conversion' } as const
  const cubes = indexCrafts({ ...catalog, items, recipes: [mixture, conversion] })

  expect(priceItemKeys(cubes, [conversion]).sort()).toEqual(['cube', 'mixture', 'potion'])
  const result = calculateRecipe(cubes, conversion, {
    prices,
    craftOverridesByItemKey: { mixture: 'auto' }
  })

  expect(result.materials[0]).toMatchObject({
    canCraft: false,
    method: 'buy',
    cost: 450,
    children: []
  })
})

it('직작이 더 저렴해도 중간재는 구매가 기본이고 보유량은 추가 지출에서만 뺀다', () => {
  const result = calculateRecipe(index, potion, {
    prices,
    ownedByItemKey: { mixture: 1, flower: 2 }
  })

  expect(result).toMatchObject({ craftCost: 455, additionalCost: 305 })
  expect(result.materials[0]).toMatchObject({ method: 'buy', cost: 450, children: [] })
})

it('직작을 선택하면 하위 재료로 원가와 추가 지출을 계산한다', () => {
  const result = calculateRecipe(index, potion, {
    prices,
    craftOverridesByItemKey: { mixture: 'craft' },
    ownedByItemKey: { mixture: 1, flower: 2 }
  })

  expect(result).toMatchObject({
    craftCost: 305,
    additionalCost: 105,
    netRevenue: 485,
    profit: 180,
    savings: 196
  })

  expect(result.materials[0]).toMatchObject({
    method: 'craft',
    purchase: { cost: 450 },
    craftCost: 300,
    children: [{ item: { key: 'flower' }, quantity: 6, cost: 300 }]
  })
})

it('자동을 명시하면 구매와 직작 중 더 저렴한 방식을 고른다', () => {
  const craftOverridesByItemKey = { mixture: 'auto' } as const
  expect(calculateRecipe(index, potion, { prices, craftOverridesByItemKey }).craftCost).toBe(305)
  const cheapMixture = quote(30)
  const cheap = { ...prices, mixture: cheapMixture }
  expect(calculateRecipe(index, potion, { prices: cheap, craftOverridesByItemKey }).craftCost).toBe(
    95
  )
  expect(
    calculateRecipe(index, potion, { prices: cheap, craftOverridesByItemKey: { mixture: 'craft' } })
      .craftCost
  ).toBe(305)
})

it('변환이 원래 재료로 돌아오면 구매가로 끝내며 다른 재료도 계산한다', () => {
  const cycle = {
    ...crystal,
    output: { itemKey: 'flower', quantity: 1 },
    materials: [{ itemKey: 'mixture', quantity: 1 }]
  }

  const loop = indexCrafts({ ...catalog, recipes: [mixture, cycle, potion] })
  expect(priceItemKeys(loop, [potion]).sort()).toEqual(['cube', 'flower', 'mixture', 'potion'])
  const result = calculateRecipe(loop, potion, {
    prices,
    craftOverridesByItemKey: { flower: 'craft', mixture: 'craft' }
  })

  expect(result.craftCost).toBe(905)
  expect(result.materials[0].children[0].children[0].canCraft).toBe(false)
})

it('교환 한도를 넘은 수량은 경매장에서 사고 보유분을 뺀 뒤 한도를 다시 적용한다', () => {
  const result = calculateRecipe(index, crystal, {
    prices,
    useAbelloExchange: true,
    craftCount: 60,
    ownedByItemKey: { flower: 30 }
  })

  expect(result).toMatchObject({ craftCost: 3000, additionalCost: 1800 })
  expect(result.materials[0].purchase).toMatchObject({ exchangeQuantity: 100, excessQuantity: 20 })
  expect(
    calculateRecipe(index, crystal, {
      prices,
      useAbelloExchange: true,
      manualPricesByItemKey: { flower: 80 }
    }).craftCost
  ).toBe(160)
  expect(
    calculateRecipe(index, crystal, {
      prices,
      useAbelloExchange: true,
      manualPricesByItemKey: { cube: 40 }
    }).craftCost
  ).toBe(100)
})

it('여러 경로의 같은 재료가 보유량과 교환 한도를 공유한다', () => {
  const recipe = {
    ...potion,
    materials: [
      { itemKey: 'mixture', quantity: 40 },
      { itemKey: 'flower', quantity: 30 }
    ]
  }

  const result = calculateRecipe(index, recipe, {
    prices,
    craftOverridesByItemKey: { mixture: 'craft' },
    useAbelloExchange: true,
    ownedByItemKey: { flower: 20 }
  })

  expect(result).toMatchObject({ craftCost: 2500, additionalCost: 1800 })
  expect(result.materials[1].purchase.excessQuantity).toBe(10)
})

it.each(['no_listing', 'unavailable'] as const)(
  '%s는 0골드로 계산하지 않고 수동 단가 0은 적용한다',
  (status) => {
    const flower = quote(null, status)
    const missing = { ...prices, flower }
    const result = calculateRecipe(index, crystal, {
      prices: missing,
      useAbelloExchange: true,
      craftCount: 51,
      ownedByItemKey: { flower: 2 }
    })

    expect(result).toMatchObject({
      craftCost: null,
      additionalCost: 2000,
      profit: null,
      savings: null
    })

    expect(
      calculateRecipe(index, crystal, { prices: missing, manualPricesByItemKey: { flower: 0 } })
        .craftCost
    ).toBe(0)
  }
)

it('NPC 판매가와 경매장가 중 낮은 단가를 쓰고 수동 단가를 우선한다', () => {
  const other = indexCrafts({
    ...catalog,
    items: { ...catalog.items, flower: { ...catalog.items.flower, npcGoldPrice: 40 } }
  })

  const flower = quote(30)

  expect(calculateRecipe(other, crystal, { prices }).craftCost).toBe(80)
  expect(calculateRecipe(other, crystal, { prices: { ...prices, flower } }).craftCost).toBe(60)
  expect(
    calculateRecipe(other, crystal, { prices, manualPricesByItemKey: { flower: 70 } }).craftCost
  ).toBe(140)
})

it.each([mixture, doll])(
  '$name 전용 장비는 기대 생산량과 목표 수량의 제작 횟수를 보정한다',
  (recipe) => {
    const result = calculateRecipe(
      index,
      { ...recipe, materials: mixture.materials },
      { prices, useSpecialtyEquipment: true, targetQuantity: 21 }
    )
    expect(result).toMatchObject({
      count: 20,
      expectedOutputQuantity: 1.05,
      totalOutput: 21,
      craftCost: 2000
    })

    expect(result.unitCost).toBeCloseTo(95.2381)
  }
)

it('마법책은 제작 한 번의 기본 재료에만 적용하고 보주 비용과 판매 수수료를 구분한다', () => {
  const materials = [1, 5, 10, 15, 35].map((quantity) => ({ itemKey: 'flower', quantity }))
  const recipe = { ...scroll, materials }
  const result = calculateRecipe(index, recipe, {
    prices,
    useSpecialtyEquipment: true,
    cardPrice: 100,
    orbSellPrice: 4001
  })

  expect(result.materials.map(({ quantity }) => quantity)).toEqual([1, 5, 9, 14, 32])
  expect(result).toMatchObject({
    materialCost: 3050,
    directCost: 3150,
    beadCost: 200,
    craftCost: 3350,
    netRevenue: 3880,
    profit: 530
  })

  expect(
    calculateRecipe(index, scroll, { prices, craftCount: 2, useSpecialtyEquipment: true })
      .materials[0].quantity
  ).toBe(28)
  expect(calculateRecipe(index, scroll, { prices })).toMatchObject({
    directCost: 750,
    craftCost: 950,
    profit: null
  })
})
