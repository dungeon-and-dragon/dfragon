import assert from 'node:assert/strict'
import test from 'node:test'
import { createNeopleClientForTest, NeopleRequestFailure } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { AmplifyPriceService } from '../src/application/amplify-prices/service.js'
import { AmplifyPriceFailure } from '../src/domain/amplify-prices/failure.js'
import { createNeopleAmplifyListing } from '../src/infrastructure/neople/amplify-prices.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const itemNames = [
  '무색 큐브 조각',
  '모순의 결정체',
  '무결점 조화의 결정체',
  '무결점 라이언 코어',
  '증폭 보호권',
  '장비 보호권',
  '이계 기운의 정화서',
  '90프로 +7 장비 증폭권',
  '+8 장비 증폭권[골고라이언]',
  '90프로 +10 장비 증폭권',
  '90프로 +10 장비 강화권',
  '90프로 +11 장비 강화권',
  '90프로 +12 장비 강화권'
]

test('GET /items/amplify-prices는 동시 요청과 반복 요청에서 품목마다 경매장을 한 번만 조회한다', async (t) => {
  // HTTP 서버가 전역 Response를 교체하기 전에 Neople 응답용 생성자를 보관한다.
  const NativeResponse = globalThis.Response
  const calls: string[] = []
  let failure: 'unavailable' | 'timeout' | 'api' | undefined
  const client = createNeopleClientForTest('synthetic-auction-key', {
    fetch: async (request) => {
      const url = new URL(request.url)
      const itemName = url.searchParams.get('itemName')
      assert(itemName)
      assert.equal(url.pathname, '/df/auction')
      assert.equal(url.searchParams.get('wordType'), 'match')
      if (failure === 'unavailable') {
        return NativeResponse.json({ error: { code: 'API002' } }, { status: 503 })
      }

      if (failure === 'timeout') {
        throw new NeopleRequestFailure('timeout')
      }

      if (failure === 'api') {
        return NativeResponse.json({
          rows: [{ itemId: 'synthetic-item', itemName, unitPrice: -1 }]
        })
      }

      calls.push(itemName)
      const row = { itemName, itemId: 'synthetic-item', itemRarity: '레어', count: 1 }
      const rows =
        itemName === '장비 보호권'
          ? []
          : [
              { ...row, unitPrice: 300 },
              { ...row, itemName: itemName + ' 상자', unitPrice: 1 },
              { ...row, unitPrice: 250 }
            ]

      return NativeResponse.json({ rows })
    }
  })
  const unused = async (): Promise<never> => {
    throw new Error('unexpected provider')
  }
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    amplifyPrices: { fetchLowestListing: createNeopleAmplifyListing(client) },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const url = (await app.getUrl()) + '/items/amplify-prices'
  assert.deepEqual(calls, [])

  for (const [kind, status, code] of [
    ['unavailable', 503, 'NEOPLE_UNAVAILABLE'],
    ['timeout', 504, 'NEOPLE_TIMEOUT'],
    ['api', 502, 'NEOPLE_API_ERROR']
  ] as const) {
    failure = kind
    const response = await fetch(url)
    assert.equal(response.status, status)
    const body = await response.json()
    assert.equal(body.error.code, code)
  }

  failure = undefined
  const responses = await Promise.all([fetch(url), fetch(url), fetch(url)])
  const first = await responses[0].json()
  assert.equal(responses[0].status, 200, JSON.stringify(first))
  assert.equal(new Date(first.fetchedAt).toISOString(), first.fetchedAt)
  assert.deepEqual(
    first.items,
    itemNames.map((itemName) =>
      itemName === '장비 보호권'
        ? { itemName, itemId: null, itemRarity: null, unitPrice: null }
        : { itemName, itemId: 'synthetic-item', itemRarity: '레어', unitPrice: 250 }
    )
  )

  for (const response of [...responses.slice(1), await fetch(url)]) {
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), first)
  }

  assert.deepEqual(calls.toSorted(), itemNames.toSorted())
})

for (const kind of ['timeout', 'unavailable'] as const) {
  test(`5분 뒤 ${kind}이면 마지막 시세와 시각을 유지하고 한 시간 뒤 재조회한다`, async () => {
    let now = 0
    let calls = 0
    let failing = false
    const service = new AmplifyPriceService(
      async (itemName) => {
        calls++

        if (failing && itemName === '모순의 결정체') {
          throw new AmplifyPriceFailure(kind)
        }

        return { itemId: 'synthetic-item', itemRarity: '레어', unitPrice: now + 1 }
      },
      () => now
    )
    const first = structuredClone(await service.get())
    now = 299_999
    assert.deepEqual(await service.get(), first)
    assert.equal(calls, itemNames.length)
    now++
    failing = true
    assert.deepEqual(await service.get(), first)
    failing = false
    now += 3_599_999
    assert.deepEqual(await service.get(), first)
    assert.equal(calls, 2 * itemNames.length)
    now++
    const fresh = await service.get()
    assert.equal(fresh.fetchedAt, new Date(now).toISOString())
    assert.equal(fresh.items[0]?.unitPrice, now + 1)
    assert.equal(calls, 3 * itemNames.length)
  })
}

test('한 품목이 실패해도 나머지 조회가 끝나기 전까지 동시 요청은 같은 실패를 받는다', async () => {
  let release!: () => void
  const pending = new Promise<null>((resolve) => {
    release = () => resolve(null)
  })
  let calls = 0
  const service = new AmplifyPriceService(async (name) => {
    calls++

    if (name === '모순의 결정체') {
      throw new AmplifyPriceFailure('timeout')
    }

    return pending
  })
  const first = assert.rejects(service.get(), { kind: 'timeout' })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const second = assert.rejects(service.get(), { kind: 'timeout' })
  release()
  await Promise.all([first, second])
  assert.equal(calls, itemNames.length)
})

for (const kind of ['api', 'internal'] as const) {
  test(`시세가 만료된 뒤 ${kind} 오류는 직전 시세로 가리지 않고 다음 요청에서 다시 조회한다`, async () => {
    let now = 0
    let failing = false
    const service = new AmplifyPriceService(
      async (itemName) => {
        if (failing && itemName === '무결점 조화의 결정체') {
          throw new AmplifyPriceFailure('timeout')
        }

        if (failing && itemName === '무결점 라이언 코어') {
          if (kind === 'internal') {
            throw new Error('unexpected failure')
          }

          throw new AmplifyPriceFailure('api')
        }

        return { itemId: 'synthetic-item', itemRarity: '레어', unitPrice: now + 1 }
      },
      () => now
    )
    await service.get()
    now = 300_000
    failing = true
    await assert.rejects(service.get(), { name: 'AmplifyPriceFailure', kind })
    failing = false
    const fresh = await service.get()
    assert.equal(fresh.fetchedAt, new Date(now).toISOString())
    assert.equal(fresh.items[0]?.unitPrice, now + 1)
  })
}
