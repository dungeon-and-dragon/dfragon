import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import type { ProfessionsCatalog } from '@dfragon/lib/professions'
import { ProfessionsService } from '../src/application/professions/index.js'
import type { ProfessionPriceDependencies } from '../src/application/professions/ports.js'
import { type ApiHttpAppOptions, createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

// Hono가 전역 Response를 바꿔도 경매장 응답은 fetch와 같은 구현으로 만든다.
const NativeResponse = globalThis.Response
const itemId = 'a'.repeat(32)
const unlistedId = 'b'.repeat(32)
const failedId = 'c'.repeat(32)
const checkedAt = '2026-12-25T12:00:00.000Z'
const start = Date.parse(checkedAt)
const day = 24 * 60 * 60 * 1000
const catalogUrl = 'https://example.test/professions.json'

function catalog(recipeKeys: string[] = []): ProfessionsCatalog {
  const item = {
    key: 'sample',
    name: '합성 재료',
    neopleItemId: itemId,
    rarity: null,
    hasOfficialIcon: false,
    tradeable: true,
    npcGoldPrice: null,
    abelloExchange: null
  }
  const equipment = { name: '합성 장비', requiredLevel: 1, confirmed: false }
  const bracelet = { ...equipment, successBonusPercent: 0 }
  const support = { ...equipment, outputBonusPercent: 0 }
  const craft = { bracelet, support: { ...equipment, chancePercent: 0, outputPercent: 0 } }

  const recipes: ProfessionsCatalog['recipes'] = recipeKeys.map((recipeKey) => ({
    recipeKey,
    profession: 'alchemist',
    kind: 'craft',
    name: '합성 제조법',
    category: 'craft',
    requiredLevel: 1,
    cardGrade: null,
    output: { itemKey: item.key, quantity: 1 },
    materials: [],
    beadMaterials: [],
    acquisition: 'default',
    recipeLearnCostGold: null,
    masteryXpRule: { type: 'level' }
  }))

  return {
    schemaVersion: 1,
    bundleVersion: 'aaaaaaaa',
    generatedAt: '2026-12-25',
    constants: { auctionFeeRate: 0, colorlessCubeItemKey: item.key },
    items: {
      sample: item,
      empty: { ...item, key: 'empty', neopleItemId: unlistedId },
      failed: { ...item, key: 'failed', neopleItemId: failedId },
      bound: { ...item, key: 'bound', tradeable: false },
      missing: { ...item, key: 'missing', neopleItemId: null }
    },
    recipes,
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
      enchanter: { bracelet, support: { ...equipment, materialChangePercent: 0, rounding: null } },
      disjointer: { bracelet: { ...equipment, chancePercent: 0, extraXp: 0 }, support }
    },
    disassembler: {
      levels: [],
      initialDurability: 0,
      durabilityLossValues: [0, 0],
      xpValues: [0, 0],
      equipmentLevelGroups: [],
      lossPerItem: null
    }
  }
}

async function runtimeOptions(environment: NodeJS.ProcessEnv = {}) {
  const configuration = await readRuntimeConfiguration({
    ...environment,
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic',
    PROFESSIONS_CATALOG_URL: catalogUrl
  })

  return createApiRuntimeOptions(configuration, testNeopleBudget())
}

async function startApi(
  t: TestContext,
  options: Pick<ApiHttpAppOptions, 'readRecipeVisibility' | 'professionPrices'>
) {
  const defaults = await runtimeOptions()
  const { app } = await createApiHttpApp({
    ...defaults,
    ...options,
    writeAccessLog: () => undefined
  })

  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  const visibleRecipes = () => fetch(`${origin}/professions/visible-recipes`)
  const postJson = (path: string, input: unknown, contentType = 'application/json') => {
    const body = typeof input === 'string' ? input : JSON.stringify(input)

    return fetch(`${origin}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body
    })
  }

  return {
    visibleRecipes,
    visibleRecipesBody: async () => {
      const response = await visibleRecipes()
      assert.equal(response.status, 200)

      return response.json()
    },
    viewRecipe: (input: unknown, contentType?: string) =>
      postJson('/professions/recipe-views', input, contentType),
    prices: (input: unknown) => postJson('/items/profession-prices', input)
  }
}

test('GET /professions/visible-recipes는 표시한 키만 DB에서 받은 순서로 반환하며 변경을 바로 반영한다', async (t) => {
  const rows = [
    { recipeKey: 'sample-a', shown: true },
    { recipeKey: 'sample-b', shown: false },
    { recipeKey: 'sample-c', shown: true }
  ]
  const api = await startApi(t, { readRecipeVisibility: async () => rows })
  const response = await api.visibleRecipes()

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { recipeKeys: ['sample-a', 'sample-c'] })

  rows.length = 0
  const empty = await api.visibleRecipes()
  assert.equal(empty.status, 200)
  assert.deepEqual(await empty.json(), { recipeKeys: [] })
})

test('공개 제조법의 클릭 수가 높은 순서로 인기 목록을 제공하고 숨긴 제조법을 제외한다', async (t) => {
  const rows = [
    { recipeKey: 'sample-c', shown: true },
    { recipeKey: 'sample-a', shown: true },
    { recipeKey: 'sample-b', shown: true },
    { recipeKey: 'sample-unviewed', shown: true }
  ]
  const readRecipeVisibility = t.mock.fn(async () => rows)
  const fetchCatalog = t.mock.fn(async () => catalog())
  const fetchLowestListing = t.mock.fn(async () => null)
  const api = await startApi(t, {
    readRecipeVisibility,
    professionPrices: { fetchCatalog, fetchLowestListing }
  })

  assert.deepEqual(await api.visibleRecipesBody(), {
    recipeKeys: ['sample-c', 'sample-a', 'sample-b', 'sample-unviewed']
  })

  for (const recipeKey of ['sample-c', 'sample-b', 'sample-a', 'sample-b']) {
    const response = await api.viewRecipe({ recipeKey })
    assert.equal(response.status, 204)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(await response.text(), '')
  }

  assert.equal(readRecipeVisibility.mock.callCount(), 1)
  assert.deepEqual(await api.visibleRecipesBody(), {
    recipeKeys: ['sample-c', 'sample-a', 'sample-b', 'sample-unviewed'],
    popularRecipeKeys: ['sample-b', 'sample-a', 'sample-c']
  })

  const viewed = rows.find((row) => row.recipeKey === 'sample-b')
  assert(viewed)
  viewed.shown = false
  assert.deepEqual(await api.visibleRecipesBody(), {
    recipeKeys: ['sample-c', 'sample-a', 'sample-unviewed'],
    popularRecipeKeys: ['sample-a', 'sample-c']
  })
  assert.equal((await api.viewRecipe({ recipeKey: 'sample-b' })).status, 400)
  assert.equal(fetchCatalog.mock.callCount(), 0)
  assert.equal(fetchLowestListing.mock.callCount(), 0)
})

test('같은 시간에 512종을 넘겨도 뒤에 선택한 공개 물품이 순위에 오른다', async () => {
  const rows = Array.from({ length: 513 }, (_, index) => ({
    recipeKey: 'item-' + index,
    shown: true
  }))
  const service = new ProfessionsService(async () => rows, {
    now: () => start,
    fetchCatalog: async () => catalog(),
    fetchLowestListing: async () => null
  })

  for (const { recipeKey } of rows) {
    await service.recordRecipeView(recipeKey)
  }
  await service.recordRecipeView('item-512')

  const result = await service.visibleRecipes()
  assert.equal(result.popularRecipeKeys?.length, rows.length)
  assert.equal(result.popularRecipeKeys?.[0], 'item-512')
})

test('시간 버킷으로 최근 7일의 클릭을 집계하고 오래 열린 화면의 클릭도 기록한다', async (t) => {
  let now = start
  const rows = ['sample-a', 'sample-b', 'sample-c'].map((recipeKey) => ({ recipeKey, shown: true }))
  const readRecipeVisibility = t.mock.fn(async () => rows)
  const api = await startApi(t, {
    readRecipeVisibility,
    professionPrices: {
      now: () => now,
      fetchCatalog: async () => catalog(),
      fetchLowestListing: async () => null
    }
  })

  for (let count = 0; count < 3; count++) {
    assert.equal((await api.viewRecipe({ recipeKey: 'sample-a' })).status, 204)
  }

  now += day
  const views = await Promise.all(
    ['sample-a', 'sample-b', 'sample-b'].map((recipeKey) => api.viewRecipe({ recipeKey }))
  )

  assert.deepEqual(
    views.map((response) => response.status),
    [204, 204, 204]
  )
  assert.equal(readRecipeVisibility.mock.callCount(), 2)

  now = start + 7 * day - 60 * 60 * 1000
  assert.deepEqual((await api.visibleRecipesBody()).popularRecipeKeys, ['sample-a', 'sample-b'])

  now = start + 7 * day
  assert.deepEqual((await api.visibleRecipesBody()).popularRecipeKeys, ['sample-b', 'sample-a'])
  assert.equal((await api.viewRecipe({ recipeKey: 'sample-c' })).status, 204)
  assert.deepEqual((await api.visibleRecipesBody()).popularRecipeKeys, [
    'sample-b',
    'sample-a',
    'sample-c'
  ])

  now += day
  assert.deepEqual((await api.visibleRecipesBody()).popularRecipeKeys, ['sample-c'])
})

test('제조법 클릭은 공개 키 한 건이 담긴 작은 JSON 요청만 기록한다', async (t) => {
  const readRecipeVisibility = t.mock.fn(async () => [
    { recipeKey: 'sample-shown', shown: true },
    { recipeKey: 'sample-hidden', shown: false }
  ])
  const api = await startApi(t, { readRecipeVisibility })
  const oversizedKey = 'a'.repeat(257)
  const invalidInputs = [
    { recipeKey: 'sample-A' },
    { recipeKey: oversizedKey },
    { recipeKey: ['sample-shown', 'sample-hidden'] },
    { recipeKey: 'sample-shown', extra: true },
    '{',
    `${' '.repeat(1024)}{"recipeKey":"sample-shown"}`
  ]

  for (const input of invalidInputs) {
    const response = await api.viewRecipe(input)
    assert.equal(response.status, 400)
    assert.equal((await response.json()).error.code, 'INVALID_PROFESSION_RECIPE')
  }

  assert.equal((await api.viewRecipe({ recipeKey: 'sample-shown' }, 'text/plain')).status, 400)
  assert.equal(readRecipeVisibility.mock.callCount(), 0)
  assert.equal((await api.viewRecipe({ recipeKey: 'sample-hidden' })).status, 400)
  assert.equal((await api.viewRecipe({ recipeKey: 'sample-unregistered' })).status, 400)
  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: ['sample-shown'] })
})

test('제조법 클릭의 노출 조회 실패를 잠시 재사용하고 목록 조회가 성공하면 클릭 기록을 재개한다', async (t) => {
  let databaseAvailable = false
  const readRecipeVisibility = t.mock.fn(async () => {
    if (!databaseAvailable) {
      throw new Error('database')
    }

    return [{ recipeKey: 'sample-a', shown: true }]
  })

  const api = await startApi(t, {
    readRecipeVisibility,
    professionPrices: {
      now: () => start,
      fetchCatalog: async () => catalog(),
      fetchLowestListing: async () => null
    }
  })

  const input = { recipeKey: 'sample-a' }
  const response = await api.viewRecipe(input)
  assert.equal(response.status, 503)
  assert.equal((await response.json()).error.code, 'PROFESSION_RECIPES_UNAVAILABLE')
  assert.equal((await api.viewRecipe(input)).status, 503)
  assert.equal(readRecipeVisibility.mock.callCount(), 1)

  databaseAvailable = true
  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: ['sample-a'] })
  assert.equal((await api.viewRecipe(input)).status, 204)
  assert.equal(readRecipeVisibility.mock.callCount(), 2)
  assert.deepEqual(await api.visibleRecipesBody(), {
    recipeKeys: ['sample-a'],
    popularRecipeKeys: ['sample-a']
  })
})

test('개발 배포에서 노출 설정이 비어 있으면 카탈로그의 모든 키를 오름차순으로 반환한다', async (t) => {
  const options = await runtimeOptions({
    DFRAGON_DEPLOYMENT: 'dev',
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_NAME: 'dfragon_dev',
    DB_USERNAME: 'dfragon_dev_api',
    DB_PASSWORD: 'synthetic'
  })

  t.after(() => options.closeDatabase?.())
  assert(options.professionPrices)

  const api = await startApi(t, {
    readRecipeVisibility: async () => [],
    professionPrices: {
      ...options.professionPrices,
      fetchCatalog: async () => catalog(['sample-b', 'sample-a'])
    }
  })
  const response = await api.visibleRecipes()

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { recipeKeys: ['sample-a', 'sample-b'] })
  assert.equal((await api.viewRecipe({ recipeKey: 'sample-b' })).status, 204)
  assert.deepEqual(await api.visibleRecipesBody(), {
    recipeKeys: ['sample-a', 'sample-b'],
    popularRecipeKeys: ['sample-b']
  })
})

test('개발 배포에서 숨김 설정만 있어도 카탈로그를 조회하지 않고 DB 설정을 따른다', async (t) => {
  const rows = [{ recipeKey: 'sample-a', shown: false }]
  const fetchCatalog = t.mock.fn(async () => catalog(['sample-a', 'sample-b']))
  const api = await startApi(t, {
    readRecipeVisibility: async () => rows,
    professionPrices: {
      showAllRecipesWhenEmpty: true,
      fetchCatalog,
      fetchLowestListing: async () => null
    }
  })

  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: [] })
  rows.push({ recipeKey: 'sample-b', shown: true })
  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: ['sample-b'] })
  assert.equal(fetchCatalog.mock.callCount(), 0)
})

test('개발 배포에서 노출 설정이 비어 있고 첫 카탈로그 조회에 실패하면 503으로 응답한다', async (t) => {
  const api = await startApi(t, {
    readRecipeVisibility: async () => [],
    professionPrices: {
      showAllRecipesWhenEmpty: true,
      fetchCatalog: async () => {
        throw new Error('catalog')
      },
      fetchLowestListing: async () => null
    }
  })
  const response = await api.visibleRecipes()

  assert.equal(response.status, 503)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal((await response.json()).error.code, 'PROFESSION_CATALOG_UNAVAILABLE')
})

test('DB가 없거나 레시피 조회에 실패하면 카탈로그를 조회하지 않고 503으로 응답한다', async (t) => {
  const fetchCatalog = t.mock.fn(async () => catalog(['sample-a']))
  const professionPrices = {
    showAllRecipesWhenEmpty: true,
    fetchCatalog,
    fetchLowestListing: async () => null
  }

  const disconnected = await startApi(t, { professionPrices })
  const failed = await startApi(t, {
    professionPrices,
    readRecipeVisibility: async () => {
      throw new Error('database')
    }
  })

  for (const api of [disconnected, failed]) {
    const response = await api.visibleRecipes()
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal((await response.json()).error.code, 'PROFESSION_RECIPES_UNAVAILABLE')
  }

  assert.equal(fetchCatalog.mock.callCount(), 0)
})

test('POST /items/profession-prices는 아이템별로 최저가, 매물 없음, 조회 실패를 구분하고 실패만 다시 조회한다', async (t) => {
  const calls: string[] = []
  const api = await startApi(t, {
    professionPrices: {
      now: () => start,
      fetchCatalog: async () => catalog(),
      fetchLowestListing: async (_name, id) => {
        calls.push(id)

        if (id === failedId) {
          throw new Error('timeout')
        }

        if (id === unlistedId) {
          return null
        }

        return { itemId, itemRarity: null, unitPrice: 1200 }
      }
    }
  })

  const request = { itemKeys: ['sample', 'empty', 'failed', 'sample'] }
  const response = await api.prices(request)

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), {
    prices: {
      sample: { status: 'ok', unitPrice: 1200, checkedAt },
      empty: { status: 'no_listing', unitPrice: null, checkedAt },
      failed: { status: 'unavailable', unitPrice: null, checkedAt }
    }
  })
  assert.equal((await api.prices(request)).status, 200)
  assert.deepEqual(calls.sort(), [itemId, unlistedId, failedId, failedId])
})

test('형식, 개수, 허용 목록을 벗어난 요청은 일부 아이템도 조회하지 않고 400으로 거절한다', async (t) => {
  let loads = 0
  let calls = 0
  const api = await startApi(t, {
    professionPrices: {
      fetchCatalog: async () => {
        loads += 1

        return catalog()
      },
      fetchLowestListing: async () => {
        calls += 1

        return null
      }
    }
  })

  const tooManyKeys = Array(201).fill('sample')
  const maxKeys = Array(200).fill('sample')

  for (const body of [
    '{',
    {},
    { itemKeys: [] },
    { itemKeys: tooManyKeys },
    { itemKeys: [1] },
    { itemKeys: ['SAMPLE'] },
    { itemKeys: [''] },
    { itemKeys: ['sample'], extra: true }
  ]) {
    assert.equal((await api.prices(body)).status, 400, JSON.stringify(body))
  }

  assert.equal(loads, 0)

  for (const key of ['unknown', 'bound', 'missing', 'constructor']) {
    assert.equal((await api.prices({ itemKeys: ['sample', key] })).status, 400, key)
  }

  assert.equal(calls, 0)
  assert.equal((await api.prices({ itemKeys: maxKeys })).status, 200)
  assert.equal(calls, 1)
  assert.equal(loads, 1)
})

test('카탈로그를 처음 가져오지 못하거나 형식이 틀리면 503으로 응답하고 이후 갱신 실패에는 마지막 목록을 쓴다', async (t) => {
  let now = start
  let loads = 0
  let source: unknown
  const api = await startApi(t, {
    readRecipeVisibility: async () => [],
    professionPrices: {
      showAllRecipesWhenEmpty: true,
      now: () => now,
      fetchCatalog: async () => {
        loads += 1

        if (!source) {
          throw new Error('catalog')
        }

        return source
      },
      fetchLowestListing: async () => null
    }
  })

  const request = { itemKeys: ['sample'] }
  assert.equal((await api.prices(request)).status, 503)
  const { items } = catalog()
  source = { items }
  assert.equal((await api.prices(request)).status, 503)
  source = catalog(['sample-a'])
  assert.equal((await api.prices(request)).status, 200)
  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: ['sample-a'] })
  assert.equal(loads, 3)
  now += 10 * 60 * 1000
  source = undefined
  const stale = await api.prices({ itemKeys: ['empty'] })
  assert.equal(stale.status, 200)
  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: ['sample-a'] })
  assert.equal(loads, 4)
  assert.equal((await api.prices({ itemKeys: ['bound'] })).status, 400)
  assert.equal(loads, 4)
  const changed = catalog()
  changed.items.sample.tradeable = false
  source = changed
  now += 60 * 1000
  assert.equal((await api.prices(request)).status, 400)
  assert.deepEqual(await api.visibleRecipesBody(), { recipeKeys: [] })
})

test('동시 요청이 카탈로그 로드와 같은 아이템의 경매장 조회를 한 번씩만 실행한다', async (t) => {
  let loads = 0
  let auctions = 0
  const mockFetch: typeof fetch = async (input) => {
    if (input === catalogUrl) {
      loads += 1

      return NativeResponse.json(catalog())
    }

    assert(input instanceof Request)
    const url = new URL(input.url)
    assert.equal(url.pathname, '/df/auction')
    assert.equal(url.searchParams.get('itemName'), '합성 재료')
    assert.equal(url.searchParams.get('wordType'), 'match')
    auctions += 1

    return NativeResponse.json({
      rows: [
        { itemName: '합성 재료', itemId: unlistedId, unitPrice: 1 },
        { itemName: '합성 재료', itemId, unitPrice: 1200 }
      ]
    })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = await runtimeOptions()
  assert(options.professionPrices)
  const service = new ProfessionsService(undefined, {
    ...options.professionPrices,
    now: () => start
  })

  const [first, second] = await Promise.all([
    service.getPrices(['sample']),
    service.getPrices(['sample'])
  ])
  assert.deepEqual(first, { prices: { sample: { status: 'ok', unitPrice: 1200, checkedAt } } })
  assert.deepEqual(second, first)
  assert.equal(loads, 1)
  assert.equal(auctions, 1)
})

test('서로 다른 요청에서 겹치는 아이템만 조회를 공유하고 나머지는 병렬로 조회한다', async () => {
  const calls: string[] = []
  let active = 0
  let peak = 0
  const service = new ProfessionsService(undefined, {
    fetchCatalog: async () => catalog(),
    fetchLowestListing: async (_name, id) => {
      calls.push(id)
      active += 1
      peak = Math.max(peak, active)
      await setImmediate()
      active -= 1

      return { itemId: id, itemRarity: null, unitPrice: 100 }
    }
  })

  const first = service.getPrices(['sample', 'empty'])
  const second = service.getPrices(['sample', 'failed'])
  const [left, right] = await Promise.all([first, second])
  assert.deepEqual(calls.sort(), [itemId, unlistedId, failedId])
  assert.equal(peak, 3)
  assert.deepEqual(left.prices.sample, right.prices.sample)
  assert.equal(left.prices.empty.unitPrice, 100)
  assert.equal(right.prices.failed.unitPrice, 100)
})

test('가격과 매물 없음은 각각 확인한 시각부터 24시간 뒤에 다시 조회한다', async () => {
  let now = start
  const calls: string[] = []
  const service = new ProfessionsService(undefined, {
    now: () => now,
    fetchCatalog: async () => catalog(),
    fetchLowestListing: async (_name, id) => {
      calls.push(id)

      if (id === unlistedId && now < start + day) {
        return null
      }

      return { itemId: id, itemRarity: null, unitPrice: calls.length }
    }
  })

  const first = await service.getPrices(['sample'])
  now += 1000
  const both = await service.getPrices(['sample', 'empty'])
  assert.deepEqual(both.prices.sample, first.prices.sample)
  assert.equal(both.prices.empty.status, 'no_listing')
  now = start + day - 1
  assert.deepEqual(await service.getPrices(['sample', 'empty']), both)
  now += 1
  const renewed = await service.getPrices(['sample', 'empty'])
  const expectedCheckedAt = new Date(now).toISOString()

  assert.deepEqual(renewed.prices.sample, {
    status: 'ok',
    unitPrice: 3,
    checkedAt: expectedCheckedAt
  })
  assert.deepEqual(renewed.prices.empty, both.prices.empty)
  now += 1000
  const listed = await service.getPrices(['empty'])
  assert.equal(listed.prices.empty.unitPrice, 4)
  assert.deepEqual(calls, [itemId, unlistedId, itemId, unlistedId])
})

test('만료 뒤 경매장 장애가 나면 가격과 checkedAt을 유지하고 15분 뒤 다시 조회한다', async () => {
  let now = start
  let calls = 0
  const prices: ProfessionPriceDependencies = {
    now: () => now,
    fetchCatalog: async () => catalog(),
    fetchLowestListing: async () => {
      calls += 1

      if (calls === 2) {
        throw new Error('timeout')
      }

      const unitPrice = calls * 100

      return { itemId, itemRarity: null, unitPrice }
    }
  }
  const service = new ProfessionsService(undefined, prices)
  const first = await service.getPrices(['sample'])
  now += day
  assert.deepEqual(await service.getPrices(['sample']), first)
  assert.equal(calls, 2)
  now += 15 * 60 * 1000 - 1
  assert.deepEqual(await service.getPrices(['sample']), first)
  assert.equal(calls, 2)
  now += 1
  const fresh = await service.getPrices(['sample'])
  const expectedCheckedAt = new Date(now).toISOString()

  assert.deepEqual(fresh.prices.sample, {
    status: 'ok',
    unitPrice: 300,
    checkedAt: expectedCheckedAt
  })
})

test('DNF980 뒤에는 전문직업의 이전 가격을 유지하고 캐시가 하나도 없는 요청은 503으로 응답한다', async (t) => {
  const request = globalThis.fetch
  let now = start
  let calls = 0
  const mockFetch: typeof fetch = async (input, init) => {
    if (!(input instanceof Request) || new URL(input.url).hostname !== 'api.neople.co.kr') {
      return request(input, init)
    }

    calls++

    if (calls === 1) {
      return NativeResponse.json({ rows: [{ itemName: '합성 재료', itemId, unitPrice: 1200 }] })
    }

    return NativeResponse.json({ error: { code: 'DNF980' } })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = await runtimeOptions()
  assert(options.professionPrices)
  const api = await startApi(t, {
    professionPrices: {
      ...options.professionPrices,
      now: () => now,
      fetchCatalog: async () => catalog()
    }
  })

  const sample = { itemKeys: ['sample'] }
  const first = await api.prices(sample)
  assert.equal(first.status, 200)

  now += day
  const stale = await api.prices(sample)
  assert.equal(stale.status, 200)
  assert.deepEqual(await stale.json(), await first.json())

  const missing = await api.prices({ itemKeys: ['empty'] })
  assert.equal(missing.status, 503)
  assert.equal((await missing.json()).error.code, 'NEOPLE_UNAVAILABLE')

  const partial = await api.prices({ itemKeys: ['sample', 'empty'] })
  assert.equal(partial.status, 200)
  const { prices } = await partial.json()
  assert.equal(prices.sample.unitPrice, 1200)
  assert.equal(prices.empty.status, 'unavailable')
  assert.equal(calls, 2)
})
