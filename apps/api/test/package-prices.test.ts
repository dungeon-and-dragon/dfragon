import { testNeopleBudget } from './fixtures/neople-budget.js'
import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { AWAKENING, FOREST_BAND, PACKAGE_MARKET } from '@dfragon/lib/package-analysis'
import type { PublicSitePosts } from '../src/application/site-posts/index.js'
import { PackagePricesService } from '../src/application/package-prices/index.js'
import type { PackagePriceDependencies } from '../src/application/package-prices/ports.js'
import { packageMarketManifest } from '../src/domain/package-prices/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

const NativeResponse = globalThis.Response
const manifestUrl = 'https://example.test/data/package-market.v1.json'
const firstId = 'a'.repeat(32)
const secondId = 'b'.repeat(32)
const otherId = 'c'.repeat(32)
const slug = 'forest-band'
const revision = '2026-12-23.1'
const path = `/blog/packages/${slug}/prices`
const query = `?revision=${revision}`
const published = { slug, revision, itemIds: [firstId, secondId] }
const manifest = {
  version: 1,
  packages: [published, { ...published, revision: 'old', itemIds: [otherId] }]
}
const hour = 60 * 60 * 1000
const checkedAt = '2026-12-25T12:00:00.000Z'
const start = Date.parse(checkedAt)
const lastSoldAt = new Date(start - hour)
const success = {
  listing: { status: 'ok', unitPrice: 1200 },
  sales: { status: 'ok', medianUnitPrice: 1100, sampleCount: 2, lastSoldAt }
} as const
const empty = { listing: { status: 'no_listing' }, sales: { status: 'no_sales' } } as const

const article = {
  kind: 'blog',
  slug,
  title: '분석',
  summary: '요약',
  category: null,
  toolPath: null,
  baselineDate: null,
  analysisKey: 'forest-band',
  publishedAt: checkedAt,
  sortOrder: 0
} as const
const sitePosts: PublicSitePosts = {
  hasPublishedAnalysis: async (key) => key === article.analysisKey,
  list: async () => [{ ...article, hasBody: true }],
  read: async () => ({ ...article, bodyMarkdown: '## 보상' })
}

async function runtimeOptions() {
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic-key',
    PACKAGE_MARKET_URL: manifestUrl
  })

  return createApiRuntimeOptions(configuration, testNeopleBudget())
}

async function startApi(
  t: TestContext,
  packagePrices: PackagePriceDependencies,
  posts: PublicSitePosts | null = sitePosts
) {
  const logs: string[] = []
  const options = await runtimeOptions()
  const { app } = await createApiHttpApp({
    ...options,
    sitePosts: posts ?? undefined,
    packagePrices: { now: () => start, ...packagePrices },
    writeAccessLog: (line) => logs.push(line)
  })

  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return {
    logs,
    get: (url = path + query) =>
      fetch(origin + url, { headers: { Authorization: 'Bearer synthetic-auth' } })
  }
}

test('656 공개를 끄면 캐시도 차단하고 판매 종료 시각부터는 글만 공개한다', async (t) => {
  const config = await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'synthetic-key' })
  const { packagePrices } = createApiRuntimeOptions(config, testNeopleBudget())
  assert.ok(packagePrices)
  const end = Date.parse('2026-12-31T06:00:00+09:00')
  let now = end - hour
  let shown = false
  let linked = true
  const fetchPrices = t.mock.fn(async () => success)
  const posts: PublicSitePosts = {
    hasPublishedAnalysis: async (key) => shown && linked && key === article.analysisKey,
    list: async () => (shown ? sitePosts.list() : []),
    read: async () => (shown ? { ...article, bodyMarkdown: '## 보상' } : null)
  }

  const api = await startApi(t, { ...packagePrices, fetchPrices, now: () => now }, posts)
  const prices = '/blog/packages/forest-band/prices?revision=2026-12-27.1'
  const detail = '/site-posts/blog/forest-band'

  async function blocked() {
    const response = await api.get(prices)
    assert.equal(response.status, 404)
    assert.equal((await response.json()).error.code, 'PACKAGE_NOT_FOUND')
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }

  await blocked()
  assert.equal(fetchPrices.mock.callCount(), 0)
  shown = true
  assert.equal((await api.get(path + query)).status, 404)
  assert.equal((await api.get(prices + '&itemId=' + otherId)).status, 400)
  assert.equal(fetchPrices.mock.callCount(), 0)
  const first = await api.get(prices)
  assert.equal(first.status, 200)
  const body = await first.json()
  assert.deepEqual(Object.keys(body.prices).sort(), Object.values(FOREST_BAND.marketIds).sort())
  assert.equal(fetchPrices.mock.callCount(), 9)
  shown = false
  assert.equal((await api.get(detail)).status, 404)
  await blocked()
  shown = true
  linked = false
  await blocked()
  linked = true
  now = end - 1
  assert.equal((await api.get(prices)).status, 200)
  now = end
  await blocked()
  assert.equal((await api.get(detail)).status, 200)
  assert.equal(fetchPrices.mock.callCount(), 9)
})

test('DB가 없거나 공개 상태를 읽지 못하면 시세를 조회하지 않고 503으로 답한다', async (t) => {
  const fetchPrices = t.mock.fn(async () => success)
  const dependencies = { fetchPrices, fetchManifest: async () => PACKAGE_MARKET, now: () => start }
  const fail = async () => {
    throw new Error('DB unavailable')
  }

  for (const posts of [null, { ...sitePosts, hasPublishedAnalysis: fail }]) {
    const api = await startApi(t, dependencies, posts)
    const response = await api.get(path + '?revision=' + FOREST_BAND.revision)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'PACKAGE_MARKET_UNAVAILABLE')
  }

  assert.equal(fetchPrices.mock.callCount(), 0)
})

test('판매 종료 시각이 지나면 대기 중인 상품 조회를 시작하지 않고 진행 중이던 요청도 닫는다', async (t) => {
  const end = Date.parse('2026-12-31T06:00:00+09:00')
  let now = end - 1
  const started: number[] = []
  const api = await startApi(t, {
    fetchManifest: async () => PACKAGE_MARKET,
    now: () => now,
    fetchPrices: async () => {
      started.push(now)
      await setImmediate()
      now = end

      return success
    }
  })

  const response = await api.get(path + '?revision=2026-12-27.1')
  assert.equal(response.status, 404)
  assert.equal((await response.json()).error.code, 'PACKAGE_NOT_FOUND')
  assert.ok(started.length > 0)
  assert.ok(started.every((time) => time < end))
})

test('상품 한 개의 조회가 끝날 때 판매가 종료되면 받은 시세를 반환하지 않는다', async (t) => {
  const end = Date.parse(FOREST_BAND.saleEndsAt)
  let now = end - 1
  const fetchPrices = t.mock.fn(async () => {
    now = end

    return success
  })
  const single = { ...published, itemIds: [firstId] }
  const api = await startApi(t, {
    fetchManifest: async () => ({ version: 1, packages: [single] }),
    fetchPrices,
    now: () => now
  })

  const response = await api.get()
  assert.equal(fetchPrices.mock.callCount(), 1)
  assert.equal(response.status, 404)
  assert.equal((await response.json()).error.code, 'PACKAGE_NOT_FOUND')
})

test('시세 목록이 비어 있으면 경매장 조회 없이 404를 반환한다', async (t) => {
  const source = { version: 1, packages: [] }
  const fetchPrices = t.mock.fn(async () => success)
  const api = await startApi(t, { fetchManifest: async () => source, fetchPrices })
  const response = await api.get('/blog/packages/forest-band/prices?revision=2026-12-27.1')

  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), {
    error: { code: 'PACKAGE_NOT_FOUND', message: '해당 버전의 패키지 글을 찾을 수 없습니다.' }
  })
  assert.equal(fetchPrices.mock.callCount(), 0)
})

test('시세 목록은 아이템이 달라도 같은 글과 버전의 조합을 두 번 허용하지 않는다', () => {
  const duplicate = { ...published, itemIds: [otherId] }
  assert.throws(() => packageMarketManifest.parse({ version: 1, packages: [published, duplicate] }))
})

test('공통 시세 목록은 API 스키마에 맞고 숲속의 유랑악단 글을 포함한다', () => {
  const parsed = packageMarketManifest.parse(PACKAGE_MARKET)

  assert.deepEqual(parsed, PACKAGE_MARKET)
  assert.ok(parsed.packages.some((item) => item.slug === 'forest-band'))
})

test('미등록 글, 다른 버전, 중복 파라미터와 강제 갱신 요청은 경매장을 조회하지 않는다', async (t) => {
  const calls: string[] = []
  const api = await startApi(t, {
    fetchManifest: async () => manifest,
    fetchPrices: async (id) => {
      calls.push(id)

      return success
    }
  })

  for (const url of [
    path,
    path + '?revision=',
    path + '?revision=bad%20value',
    path + query + '&revision=old',
    path + query + '&force=1',
    path + query + '&itemId=' + otherId,
    '/blog/packages/bad%2Fslug/prices' + query
  ]) {
    assert.equal((await api.get(url)).status, 400, url)
  }

  assert.equal((await api.get('/blog/packages/draft/prices' + query)).status, 404)
  assert.equal((await api.get(path + '?revision=missing')).status, 404)
  assert.deepEqual(calls, [])
})

test('manifest 전체가 유효할 때만 등록된 시세를 반환하고 공개를 취소한 동안만 캐시를 숨긴다', async (t) => {
  let source: unknown
  const calls: string[] = []
  const api = await startApi(t, {
    fetchManifest: async () => {
      if (source === undefined) {
        throw new Error('synthetic-key')
      }

      return source
    },
    fetchPrices: async (id) => {
      calls.push(id)

      return empty
    }
  })

  for (source of [
    undefined,
    { ...manifest, version: 2 },
    { version: 1, packages: [published, published] },
    {
      version: 1,
      packages: [published, { ...published, revision: 'other', itemIds: ['invalid'] }]
    },
    { version: 1, packages: [{ ...published, approved: false }] }
  ]) {
    const response = await api.get()

    assert.equal(response.status, 503)
    assert.equal((await response.text()).includes('synthetic-key'), false)
  }

  assert.deepEqual(calls, [])
  source = manifest
  const first = await api.get()
  assert.equal(first.status, 200)
  source = { version: 1, packages: [] }
  const hidden = await api.get()
  assert.equal(hidden.status, 404)
  assert.deepEqual(await hidden.json(), {
    error: { code: 'PACKAGE_NOT_FOUND', message: '해당 버전의 패키지 글을 찾을 수 없습니다.' }
  })
  source = manifest
  const restored = await api.get()
  assert.equal(restored.status, 200)
  assert.deepEqual(await restored.json(), await first.json())
  assert.deepEqual(calls.sort(), [firstId, secondId])
  assert(api.logs.some((line) => line.includes('PACKAGE_MARKET_UNAVAILABLE')))
  assert(!api.logs.join('').includes('synthetic-key'))
  assert(!api.logs.join('').includes('synthetic-auth'))
})

test('같은 아이템의 동시 조회를 공유하고 1시간이 지나도 다음 방문 전까지 갱신하지 않는다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: start })
  const calls: string[] = []
  const service = new PackagePricesService(
    {
      fetchManifest: async () => ({
        version: 1,
        packages: [published, { ...published, revision: 'other', itemIds: [firstId, firstId] }]
      }),
      fetchPrices: async (id) => {
        calls.push(id)
        await setImmediate()

        if (id === firstId) {
          return success
        }

        return empty
      },
      now: () => Date.now()
    },
    sitePosts.hasPublishedAnalysis
  )

  const [first, second] = await Promise.all([
    service.getPrices(slug, revision),
    service.getPrices(slug, 'other')
  ])

  assert.deepEqual(second.prices, { [firstId]: first.prices[firstId] })
  assert.deepEqual(first.prices[secondId], {
    listing: { status: 'no_listing', checkedAt },
    sales: { status: 'no_sales', checkedAt }
  })
  t.mock.timers.tick(hour - 1)
  assert.deepEqual(await service.getPrices(slug, revision), first)
  t.mock.timers.tick(1)
  assert.deepEqual(calls.sort(), [firstId, secondId])
  const refreshed = await service.getPrices(slug, revision)
  assert.equal(refreshed.prices[firstId].listing.checkedAt, new Date(start + hour).toISOString())
  assert.deepEqual(calls.sort(), [firstId, firstId, secondId, secondId])
  t.mock.timers.tick(hour * 3)
  assert.equal(calls.length, 4)
})

test('점검과 부분 실패 시 등록가와 거래가별로 마지막 성공 시각을 유지하고 이전 가격이 없으면 조회 실패로 답한다', async (t) => {
  let now = start
  const api = await startApi(t, {
    fetchManifest: async () => manifest,
    fetchPrices: async (id) => {
      if (id === secondId || now >= start + 2 * hour) {
        throw new Error('synthetic-key')
      }

      if (now === start) {
        return success
      }

      return {
        listing: { status: 'temporary_failure' },
        sales: { ...success.sales, medianUnitPrice: 1300 }
      }
    },
    now: () => now
  })

  const first = await api.get()

  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), 'no-store')
  const unavailable = { status: 'unavailable', checkedAt: null }
  const listing = { ...success.listing, checkedAt }
  const soldAt = lastSoldAt.toISOString()
  const sales = { ...success.sales, checkedAt, lastSoldAt: soldAt }

  assert.deepEqual(await first.json(), {
    slug,
    revision,
    prices: {
      [firstId]: { listing, sales },
      [secondId]: { listing: unavailable, sales: unavailable }
    }
  })
  now += hour
  const partial = await api.get()
  const staleListing = { ...listing, status: 'stale' }
  const refreshedAt = new Date(now).toISOString()
  const freshSales = { ...sales, medianUnitPrice: 1300, checkedAt: refreshedAt }

  assert.deepEqual(await partial.json(), {
    slug,
    revision,
    prices: {
      [firstId]: { listing: staleListing, sales: freshSales },
      [secondId]: { listing: unavailable, sales: unavailable }
    }
  })
  now += hour
  const blocked = await api.get()
  assert.deepEqual(await blocked.json(), {
    slug,
    revision,
    prices: {
      [firstId]: { listing: staleListing, sales: { ...freshSales, status: 'stale' } },
      [secondId]: { listing: unavailable, sales: unavailable }
    }
  })
  assert(api.logs.length > 0)
  assert(!api.logs.join('').includes('synthetic-key'))
  assert(!api.logs.join('').includes('synthetic-auth'))
})

test('runtime은 설정한 manifest에서 해당 버전의 ID만 골라 등록가와 거래가를 각각 한 번 조회한다', async (t) => {
  const calls: string[] = []
  const { revision, marketIds } = FOREST_BAND
  const ids = Object.values(marketIds)
  let remote: unknown = manifest
  const mockFetch: typeof fetch = async (input, init) => {
    if (input === manifestUrl) {
      const headers = new Headers(init?.headers)
      assert.equal(headers.has('authorization'), false)
      assert.equal(headers.has('cookie'), false)
      assert.equal(headers.has('apikey'), false)

      return NativeResponse.json(remote)
    }

    assert(input instanceof Request)
    const url = new URL(input.url)
    const id = url.searchParams.get('itemId')
    calls.push(`${url.pathname}:${id}`)

    return NativeResponse.json({
      rows: url.pathname === '/df/auction' ? [{ itemId: id, unitPrice: 1200, count: 1 }] : []
    })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = await runtimeOptions()
  assert(options.packagePrices)
  const service = new PackagePricesService(
    { ...options.packagePrices, now: () => start },
    sitePosts.hasPublishedAnalysis
  )

  await assert.rejects(service.getPrices(slug, published.revision), { kind: 'notFound' })
  remote = { version: 1, packages: [{ slug, revision: published.revision, itemIds: ids }] }
  await assert.rejects(service.getPrices(slug, revision), { kind: 'notFound' })
  const mismatchedIds = [...ids.slice(1), otherId]
  remote = { version: 1, packages: [{ slug, revision, itemIds: mismatchedIds }] }
  await assert.rejects(service.getPrices(slug, revision), { kind: 'notFound' })
  assert.deepEqual(calls, [])
  remote = PACKAGE_MARKET
  const first = await service.getPrices(slug, revision)

  assert.deepEqual(first.prices[marketIds.bundle], {
    listing: { status: 'ok', unitPrice: 1200, checkedAt },
    sales: { status: 'no_sales', checkedAt }
  })
  assert.deepEqual(await service.getPrices(slug, revision), first)
  assert.deepEqual(
    calls.sort(),
    ids.flatMap((id) => [`/df/auction:${id}`, `/df/auction-sold:${id}`]).sort()
  )
})

test('DNF980으로 시세가 모두 차단되면 503을 반환하고 점검 종료 직후 다시 조회한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const request = globalThis.fetch
  const calls: string[] = []
  const mockFetch: typeof fetch = async (input, init) => {
    if (!(input instanceof Request) || new URL(input.url).hostname !== 'api.neople.co.kr') {
      return request(input, init)
    }

    const url = new URL(input.url)
    calls.push(url.pathname)

    if (calls.length === 1) {
      return NativeResponse.json({ error: { code: 'DNF980' } })
    }

    return NativeResponse.json({ rows: [] })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = await runtimeOptions()
  assert(options.packagePrices)
  const api = await startApi(t, { ...options.packagePrices, fetchManifest: async () => manifest })
  const search = options.search.searchCharacters
  const input = { serverId: 'cain', characterName: '합성', limit: 10 }

  await assert.rejects(search(input), { kind: 'unavailable' })

  const blocked = await api.get()
  assert.equal(blocked.status, 503)
  assert.equal((await blocked.json()).error.code, 'NEOPLE_UNAVAILABLE')
  assert.equal(calls.length, 1)

  t.mock.timers.tick(10 * 60 * 1000)
  const recovered = await api.get()
  assert.equal(recovered.status, 200)
  const { prices } = await recovered.json()

  assert.equal(prices[firstId].listing.status, 'no_listing')
  assert.equal(prices[secondId].sales.status, 'no_sales')
  assert.equal(calls.length, 5)

  assert.equal((await api.get()).status, 200)
  assert.equal(calls.length, 5)
})

test('시세가 전부 실패하면 503을 주고 일부 가격이나 이전 가격이 있으면 200으로 응답한다', async (t) => {
  let now = start
  let failed = true
  const api = await startApi(t, {
    fetchManifest: async () => manifest,
    fetchPrices: async (id) => {
      if (failed || id === secondId) {
        return { listing: { status: 'temporary_failure' }, sales: { status: 'temporary_failure' } }
      }

      return { listing: success.listing, sales: { status: 'temporary_failure' } }
    },
    now: () => now
  })

  const unavailable = await api.get()
  assert.equal(unavailable.status, 503)
  assert.equal((await unavailable.json()).error.code, 'NEOPLE_UNAVAILABLE')

  failed = false
  const partial = await api.get()
  assert.equal(partial.status, 200)
  const { prices } = await partial.json()

  assert.equal(prices[firstId].listing.status, 'ok')
  assert.equal(prices[firstId].sales.status, 'unavailable')
  assert.equal(prices[secondId].listing.status, 'unavailable')

  now += hour
  failed = true
  const stale = await api.get()
  assert.equal(stale.status, 200)
  const previous = await stale.json()

  assert.deepEqual(previous.prices[firstId].listing, {
    status: 'stale',
    unitPrice: 1200,
    checkedAt
  })

  assert.equal(previous.prices[secondId].sales.status, 'unavailable')

  failed = false
  const recovered = await api.get()
  assert.equal(recovered.status, 200)
  assert.equal((await recovered.json()).prices[firstId].listing.status, 'ok')
})

test('등록가를 받고 거래가에서 DNF980을 만나면 등록가를 유지하고 차단 해제 뒤 거래가를 다시 조회한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start })
  let salesCalls = 0
  const mockFetch: typeof fetch = async (input) => {
    assert(input instanceof Request)
    const url = new URL(input.url)

    if (url.pathname === '/df/auction') {
      return NativeResponse.json({ rows: [{ itemId: otherId, unitPrice: 1200, count: 1 }] })
    }

    assert.equal(url.pathname, '/df/auction-sold')
    salesCalls++

    if (salesCalls === 1) {
      return NativeResponse.json({ error: { code: 'DNF980' } })
    }

    return NativeResponse.json({ rows: [] })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = await runtimeOptions()
  assert(options.packagePrices)
  const service = new PackagePricesService(
    { ...options.packagePrices, fetchManifest: async () => manifest },
    sitePosts.hasPublishedAnalysis
  )
  const partial = await service.getPrices(slug, 'old')
  assert.equal(partial.prices[otherId].listing.status, 'ok')
  assert.equal(partial.prices[otherId].sales.status, 'unavailable')

  const blocked = await service.getPrices(slug, 'old')
  const listing = blocked.prices[otherId].listing
  assert(listing.status === 'ok' || listing.status === 'stale')
  assert.equal(listing.unitPrice, 1200)
  assert.equal(salesCalls, 1)

  t.mock.timers.tick(10 * 60 * 1000)
  const recovered = await service.getPrices(slug, 'old')
  assert.equal(recovered.prices[otherId].sales.status, 'no_sales')
  assert.equal(salesCalls, 2)
})

test('점검 중에는 매물 없음과 거래 없음 기록의 확인 시각을 유지하고 차단 해제 뒤 바로 갱신한다', async (t) => {
  const maintenanceEnd = start + 10 * 60 * 1000
  let now = start
  const failure = { status: 'temporary_failure' } as const
  const api = await startApi(t, {
    fetchManifest: async () => manifest,
    isMaintenance: () => now < maintenanceEnd,
    fetchPrices: async (id) => {
      if (now === start) {
        const listing = id === firstId ? empty.listing : failure
        const sales = id === secondId ? empty.sales : failure

        return { listing, sales }
      }

      if (now < maintenanceEnd) {
        return { listing: failure, sales: failure }
      }

      return success
    },
    now: () => now
  })

  const partial = await api.get()
  assert.equal(partial.status, 200)
  const first = await partial.json()
  assert.deepEqual(first.prices[firstId].listing, { status: 'no_listing', checkedAt })
  assert.deepEqual(first.prices[secondId].sales, { status: 'no_sales', checkedAt })

  now += 1000
  const blocked = await api.get()
  assert.equal(blocked.status, 200)
  assert.deepEqual(await blocked.json(), first)

  now = maintenanceEnd
  const recovered = await api.get()
  const { prices } = await recovered.json()
  assert.equal(prices[firstId].listing.status, 'ok')
  assert.equal(prices[secondId].sales.status, 'ok')
})

test('각성의 서는 공개된 분석에서만 판매 종료 후에도 저장한 시세를 읽는다', async (t) => {
  let shown = false
  const quotes = [
    {
      marketId: 'awakening-bundle',
      kind: 'listing' as const,
      gold: 30_000_000,
      checkedAt: '2027-01-27T20:50:03.000Z'
    }
  ]
  const goldRate = {
    wonPerMillionGold: 600,
    sampleCount: 7,
    checkedAt: '2027-01-27T15:00:03.000Z'
  }
  let failGoldRate = false
  let failQuotes = false
  const readQuotes = t.mock.fn(async () => {
    if (failQuotes) {
      throw new Error('synthetic DB failure')
    }

    return quotes
  })
  const readGoldRate = t.mock.fn(async (slug: string, startsAt: Date, endsAt: Date) => {
    assert.equal(slug, AWAKENING.slug)
    assert.equal(startsAt.toISOString(), '2026-12-31T15:00:00.000Z')
    assert.equal(endsAt.toISOString(), '2027-01-27T21:00:00.000Z')
    if (failGoldRate) {
      throw new Error('synthetic DB failure')
    }

    return goldRate
  })
  const { get } = await startApi(
    t,
    {
      now: () => Date.parse(AWAKENING.saleEndsAt),
      fetchManifest: () => assert.fail(),
      fetchPrices: () => assert.fail(),
      readQuotes,
      readGoldRate
    },
    { ...sitePosts, hasPublishedAnalysis: async (key) => shown && key === AWAKENING.slug }
  )
  const url = '/blog/packages/' + AWAKENING.slug + '/snapshot?revision=' + AWAKENING.revision
  assert.equal((await get(url)).status, 404)
  shown = true
  assert.equal((await get(url + 'x')).status, 404)
  assert.equal(readQuotes.mock.callCount(), 0)
  assert.equal(readGoldRate.mock.callCount(), 0)
  const response = await get(url)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    slug: AWAKENING.slug,
    revision: AWAKENING.revision,
    quotes,
    goldRate
  })
  assert.equal(readQuotes.mock.callCount(), 1)

  failGoldRate = true
  const partial = await get(url)
  assert.equal(partial.status, 200)
  assert.deepEqual(await partial.json(), {
    slug: AWAKENING.slug,
    revision: AWAKENING.revision,
    quotes,
    goldRate: null
  })

  failQuotes = true
  assert.equal((await get(url)).status, 503)
})

test('각성의 서 시세 이력은 정시 슬롯 시간축으로 관측값, 매물 없음, 결측을 구분해 반환한다', async (t) => {
  let shown = false
  let now = Date.parse('2027-01-01T02:30:00.000Z')
  let failHistory = false
  let entries = [
    {
      marketId: 'awakening-bundle',
      kind: 'listing' as const,
      gold: 30_000_000,
      scheduledAt: '2027-01-01T00:00:00.000Z',
      checkedAt: '2027-01-01T00:00:05.000Z'
    },
    {
      marketId: 'awakening-bundle',
      kind: 'sales' as const,
      gold: null,
      scheduledAt: '2027-01-01T00:00:00.000Z',
      checkedAt: '2027-01-01T00:00:05.000Z'
    },
    {
      marketId: 'awakening-bundle',
      kind: 'listing' as const,
      gold: 31_000_000,
      scheduledAt: '2027-01-01T02:00:00.000Z',
      checkedAt: '2027-01-01T02:00:04.000Z'
    },
    {
      marketId: 'unknown-item',
      kind: 'listing' as const,
      gold: 1_000_000,
      scheduledAt: '2027-01-01T00:00:00.000Z',
      checkedAt: '2027-01-01T00:00:05.000Z'
    }
  ]

  const readHistory = t.mock.fn(
    async (slug: string, revision: string, query?: { from?: Date; to?: Date }) => {
      assert.equal(slug, AWAKENING.slug)
      assert.equal(revision, AWAKENING.revision)
      assert.equal(query?.from?.toISOString(), '2026-12-31T15:00:00.000Z')
      assert.equal(query?.to?.toISOString(), '2027-01-27T21:00:00.000Z')

      if (failHistory) {
        throw new Error('synthetic DB failure')
      }

      return entries
    }
  )

  const { get } = await startApi(
    t,
    {
      now: () => now,
      fetchManifest: () => assert.fail(),
      fetchPrices: () => assert.fail(),
      readHistory
    },
    { ...sitePosts, hasPublishedAnalysis: async (key) => shown && key === AWAKENING.slug }
  )

  const url = '/blog/packages/' + AWAKENING.slug + '/history?revision=' + AWAKENING.revision
  assert.equal((await get('/blog/packages/' + AWAKENING.slug + '/history')).status, 400)
  assert.equal((await get(url + '&extra=1')).status, 400)
  assert.equal((await get(url)).status, 404)

  shown = true
  assert.equal((await get(url + 'x')).status, 404)
  assert.equal((await get('/blog/packages/forest-band/history?revision=' + revision)).status, 404)
  assert.equal(readHistory.mock.callCount(), 0)

  const response = await get(url)
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.slug, AWAKENING.slug)
  assert.equal(body.revision, AWAKENING.revision)
  assert.equal(body.observedFrom, '2027-01-01T00:00:00.000Z')
  assert.equal(body.ended, false)
  assert.deepEqual(body.scheduledAt, [
    '2027-01-01T00:00:00.000Z',
    '2027-01-01T01:00:00.000Z',
    '2027-01-01T02:00:00.000Z'
  ])
  assert.deepEqual(Object.keys(body.items).sort(), Object.keys(AWAKENING.items).sort())
  assert.deepEqual(body.items['awakening-bundle'], {
    listing: [30_000_000, 'missing', 31_000_000],
    sales: [null, 'missing', 'missing']
  })
  assert.deepEqual(body.items['awakening-aura'], {
    listing: ['missing', 'missing', 'missing'],
    sales: ['missing', 'missing', 'missing']
  })

  entries = []
  now = Date.parse(AWAKENING.saleEndsAt)
  const emptyResponse = await get(url)
  assert.equal(emptyResponse.status, 200)
  const emptyBody = await emptyResponse.json()
  assert.equal(emptyBody.observedFrom, null)
  assert.equal(emptyBody.ended, true)
  assert.deepEqual(emptyBody.scheduledAt, [])
  assert.deepEqual(emptyBody.items['awakening-bundle'], { listing: [], sales: [] })

  failHistory = true
  assert.equal((await get(url)).status, 503)
})
