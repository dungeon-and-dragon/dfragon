import assert from 'node:assert/strict'
import test from 'node:test'
import { createNeopleClientForTest } from '@dfragon/neople'
import { createNeopleAuctionMarketPrices } from '../src/infrastructure/neople/index.js'

const now = Date.parse('2026-12-11T00:00:00Z')
const listing = { itemId: 'box', count: 1, unitPrice: 300 }
const sale = { ...listing, soldDate: '2026-12-11 08:59:59' }

function marketPrices(listings: unknown, sales: unknown) {
  const neople = createNeopleClientForTest('synthetic-key', {
    origin: 'http://neople.test',
    fetch: async (request) => {
      const url = new URL(request.url)
      const result = url.pathname === '/df/auction' ? listings : sales

      if (result instanceof Error) {
        throw result
      }

      if (result instanceof Response) {
        return result
      }

      return Response.json(result)
    }
  })

  const fetchPrices = createNeopleAuctionMarketPrices(neople, () => now)

  return fetchPrices('box')
}

test('다른 아이템과 단가, 수량이 잘못된 행은 최저가와 거래가에서 제외한다', async () => {
  const ignored = [
    { ...sale, itemId: 'other', unitPrice: 1 },
    ...[0, -1, 1.5, '1', Number.MAX_SAFE_INTEGER + 1, null].flatMap((value) => [
      { ...sale, count: value, unitPrice: 2 },
      { ...sale, unitPrice: value }
    ])
  ]

  const prices = await marketPrices(
    { rows: [...ignored, listing, { ...listing, unitPrice: 250, count: 3 }] },
    {
      rows: [...ignored, sale, { ...sale, unitPrice: 200, count: 100 }, { ...sale, unitPrice: 900 }]
    }
  )

  const lastSoldAt = new Date('2026-12-10T23:59:59Z')

  assert.deepEqual(prices, {
    listing: { status: 'ok', unitPrice: 250 },
    sales: {
      status: 'ok',
      medianUnitPrice: 300,
      sampleCount: 3,
      lastSoldAt
    }
  })
})

test('한국 시각으로 7일 전과 현재를 포함하고 범위 밖은 제외해 두 단가의 평균을 구한다', async () => {
  const { sales } = await marketPrices(
    { rows: [] },
    {
      rows: [
        { ...sale, soldDate: '2026-12-04 08:59:59', unitPrice: 1 },
        { ...sale, soldDate: '2026-02-30 08:00:00', unitPrice: 1 },
        { ...sale, soldDate: '2026-12-04 09:00', unitPrice: 100 },
        { ...sale, soldDate: '2026-12-11 09:00:01', unitPrice: 1 },
        { ...sale, soldDate: '2026-12-11 09:00:00', unitPrice: 201 }
      ]
    }
  )

  const lastSoldAt = new Date(now)

  assert.deepEqual(sales, {
    status: 'ok',
    medianUnitPrice: 150.5,
    sampleCount: 2,
    lastSoldAt
  })
})

test('응답 순서와 무관하게 조건에 맞는 거래 중 최신 30건의 단가만 집계한다', async () => {
  const rows = Array.from({ length: 32 }, (_, index) => {
    const unitPrice = index < 2 || index === 31 ? 1000 + index : index + 1
    const soldDate = `2026-12-11 08:00:${String(index).padStart(2, '0')}`

    return { ...sale, unitPrice, soldDate }
  })

  const { sales } = await marketPrices(
    { rows: [] },
    {
      rows: [
        { ...sale, itemId: 'other' },
        { ...sale, count: 0 },
        ...rows.slice(12),
        ...rows.slice(0, 12)
      ]
    }
  )

  const lastSoldAt = new Date('2026-12-10T23:00:31Z')

  assert.deepEqual(sales, {
    status: 'ok',
    medianUnitPrice: 17.5,
    sampleCount: 30,
    lastSoldAt
  })
})

test('빈 목록, 다른 아이템만 있는 목록, 오래된 거래만 있는 목록은 시세가 없다', async () => {
  const empty = { listing: { status: 'no_listing' }, sales: { status: 'no_sales' } }
  const other = { ...sale, itemId: 'other' }
  const invalidOther = { ...other, count: -1 }
  const expired = { ...sale, soldDate: '2026-12-01 00:00:00' }

  assert.deepEqual(await marketPrices({ rows: [] }, { rows: [] }), empty)
  assert.deepEqual(
    await marketPrices({ rows: [invalidOther] }, { rows: [other, invalidOther, expired] }),
    empty
  )
})

test('잘못된 JSON, 응답 구조, 거래 시각과 유효한 단가나 수량이 없는 응답은 구분해 반환한다', async () => {
  const invalid = { listing: { status: 'invalid_response' }, sales: { status: 'invalid_response' } }

  const malformed = new Response('no json')
  assert.deepEqual(await marketPrices(malformed, { rows: null }), invalid)

  const other = { ...sale, itemId: 'other' }
  assert.deepEqual(
    await marketPrices({ rows: [other, { ...listing, count: 0 }] }, { rows: [other, listing] }),
    invalid
  )
  assert.deepEqual(
    await marketPrices(
      { rows: [{ ...listing, unitPrice: -1 }] },
      { rows: [{ ...sale, soldDate: '2026-02-30 08:00:00' }] }
    ),
    invalid
  )
})

test('한쪽의 일시적 실패가 반대쪽 조회 결과를 지우지 않는다', async () => {
  const unavailable = new Response('unavailable', { status: 503 })

  assert.deepEqual(await marketPrices({ rows: [listing] }, unavailable), {
    listing: { status: 'ok', unitPrice: 300 },
    sales: { status: 'temporary_failure' }
  })

  const networkError = new TypeError('fetch failed')
  assert.deepEqual(await marketPrices(networkError, { rows: [] }), {
    listing: { status: 'temporary_failure' },
    sales: { status: 'no_sales' }
  })
})
