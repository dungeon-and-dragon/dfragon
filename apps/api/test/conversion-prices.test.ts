import assert from 'node:assert/strict'
import test from 'node:test'
import { createNeopleClientForTest } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { FetchLowestListing } from '../src/application/conversion-prices/ports.js'
import { ConversionPriceService } from '../src/application/conversion-prices/service.js'
import { ConversionPriceFailure } from '../src/domain/conversion-prices/failure.js'
import { createNeopleConversionListing } from '../src/infrastructure/neople/conversion-prices.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const BLACK_PURIFICATION = '흑아 태초 변환서 - 칠흑의 정화'
const CONVERSION_COUNT = 12

function recordingListing(unitPrice: (itemName: string) => number | null) {
  const calls: string[] = []
  const fetchLowestListing: FetchLowestListing = async (itemName) => {
    calls.push(itemName)
    const price = unitPrice(itemName)

    if (price === null) {
      return null
    }

    return { itemId: 'synthetic-conversion', itemRarity: '태초', unitPrice: price }
  }

  return { calls, fetchLowestListing }
}

test('흑아 태초 장비가 있는 세트마다 변환서 최저가를 주고, 매물이 없으면 가격과 itemId를 null로 둔다', async () => {
  const { calls, fetchLowestListing } = recordingListing((itemName) =>
    itemName === BLACK_PURIFICATION ? null : 5000
  )
  const { conversions } = await new ConversionPriceService(fetchLowestListing).get()

  assert.equal(conversions.length, CONVERSION_COUNT)
  assert.deepEqual(
    conversions.map(({ itemName }) => itemName),
    calls
  )
  assert.deepEqual(
    conversions.find(({ itemName }) => itemName === BLACK_PURIFICATION),
    { itemId: null, itemName: BLACK_PURIFICATION, itemRarity: null, unitPrice: null }
  )
  assert(
    conversions
      .filter(({ itemName }) => itemName !== BLACK_PURIFICATION)
      .every(({ unitPrice }) => unitPrice === 5000)
  )
})

test('변환서 가격은 5분 동안 다시 조회하지 않고, 실패는 저장하지 않는다', async () => {
  let now = 0
  let failing = true
  const { calls, fetchLowestListing } = recordingListing(() => {
    if (failing) {
      throw new ConversionPriceFailure('timeout')
    }

    return 5000
  })
  const service = new ConversionPriceService(fetchLowestListing, () => now)

  await assert.rejects(service.get(), (error) => {
    assert(error instanceof ConversionPriceFailure)
    assert.equal(error.kind, 'timeout')

    return true
  })
  failing = false
  calls.length = 0
  await service.get()
  now = 5 * 60 * 1000 - 1
  await service.get()
  assert.equal(calls.length, CONVERSION_COUNT)

  now = 5 * 60 * 1000
  await service.get()
  assert.equal(calls.length, CONVERSION_COUNT * 2)
})

test('Neople 오류를 변환서 가격 오류로 바꾼다', async () => {
  const fetchLowestListing = createNeopleConversionListing(
    createNeopleClientForTest('synthetic-auction-key', {
      fetch: async () =>
        new Response(JSON.stringify({ error: { code: 'API002' } }), {
          status: 503,
          headers: { 'content-type': 'application/json' }
        })
    })
  )

  await assert.rejects(fetchLowestListing(BLACK_PURIFICATION), (error) => {
    assert(error instanceof ConversionPriceFailure)
    assert.equal(error.kind, 'unavailable')

    return true
  })
})

test('GET /items/conversion-prices는 변환서별 가격을, 실패하면 실패 종류별 오류 본문을 준다', async (t) => {
  const unusedProvider = async (): Promise<never> => {
    throw new Error('conversion price test must not call character providers')
  }
  let failure: Error | undefined
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unusedProvider },
    details: { fetchDetails: unusedProvider, catalog: new CatalogService(unusedProvider) },
    todayGrade: { fetchShopGrade: unusedProvider },
    conversionPrices: {
      fetchLowestListing: async () => {
        if (failure !== undefined) {
          throw failure
        }

        return { itemId: 'synthetic-conversion', itemRarity: '태초', unitPrice: 8_000_000 }
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  failure = new ConversionPriceFailure('unavailable')
  const failed = await fetch(`${origin}/items/conversion-prices`)
  assert.equal(failed.status, 503)
  assert.deepEqual(await failed.json(), {
    error: {
      code: 'NEOPLE_UNAVAILABLE',
      message: '현재 변환서 가격을 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.'
    }
  })

  failure = undefined
  const response = await fetch(`${origin}/items/conversion-prices`)
  assert.equal(response.status, 200)
  const body = (await response.json()) as { conversions: unknown[] }
  assert.equal(body.conversions.length, CONVERSION_COUNT)
  assert.deepEqual(
    body.conversions.find(
      (conversion) => (conversion as { itemName: string }).itemName === BLACK_PURIFICATION
    ),
    {
      itemId: 'synthetic-conversion',
      itemName: BLACK_PURIFICATION,
      itemRarity: '태초',
      unitPrice: 8_000_000
    }
  )
})

test('변환서 가격 갱신이 unavailable이면 이전 가격을 주고 다음 요청에서 바로 갱신한다', async () => {
  let now = 0
  let failure: ConversionPriceFailure | undefined
  const { fetchLowestListing } = recordingListing(() => {
    if (failure) {
      throw failure
    }

    if (now === 0) {
      return 100
    }

    return 200
  })

  const service = new ConversionPriceService(fetchLowestListing, () => now)
  const first = await service.get()

  now += 5 * 60 * 1000
  failure = new ConversionPriceFailure('unavailable')
  assert.deepEqual(await service.get(), first)

  failure = new ConversionPriceFailure('api')
  await assert.rejects(service.get(), { kind: 'api' })

  failure = undefined
  assert.equal((await service.get()).conversions[0].unitPrice, 200)
})
