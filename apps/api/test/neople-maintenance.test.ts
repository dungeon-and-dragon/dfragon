import { testNeopleBudget } from './fixtures/neople-budget.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { NeopleMaintenanceController } from '../src/presentation/http/neople-maintenance/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

const NativeResponse = globalThis.Response
const environment = { PORT: '3000', NEOPLE_API_KEY: 'synthetic' }
const deployment = {
  ...environment,
  DFRAGON_DEPLOYMENT: 'dev',
  DB_HOST: '127.0.0.1',
  DB_PORT: '1',
  DB_NAME: 'dfragon_dev',
  DB_USERNAME: 'dfragon_dev_api',
  DB_PASSWORD: 'synthetic'
}

function localStore() {
  let observedAt: Date | undefined

  return {
    read: async () => ({ windows: [], observedAt }),
    report: async (time: Date) => {
      observedAt = time
    }
  }
}

const start = Date.parse('2026-12-24T04:30:00+09:00')
const startsAt = new Date(start)
const endsAt = new Date(start + 3000)
const query = { serverId: 'cain', characterName: '합성', limit: 10 }

test('공개 점검 경로는 시간만 읽기 전용으로 제공하고 DB 오류를 빈 일정으로 보내지 않는다', async (t) => {
  let failed = false
  const observedAt = new Date(start - 1000)
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration(environment),
    testNeopleBudget()
  )
  const { app } = await createApiHttpApp({
    ...options,
    readMaintenance: async () => {
      if (failed) {
        throw new Error('synthetic database error')
      }

      return { windows: [{ startsAt, endsAt, noticeId: '123' }], observedAt }
    }
  })

  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const url = new URL('/neople/maintenance', await app.getUrl())
  const response = await fetch(url)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const startTime = startsAt.toISOString()
  const endTime = endsAt.toISOString()
  const observationTime = observedAt.toISOString()

  assert.deepEqual(await response.json(), {
    windows: [{ startsAt: startTime, endsAt: endTime }],
    observedAt: observationTime
  })
  assert.equal((await fetch(url, { method: 'POST' })).status, 404)

  failed = true
  const failure = await fetch(url)
  assert.equal(failure.status, 503)
  assert.deepEqual(await failure.json(), { status: 'unavailable' })
})

test('동시에 들어온 점검 조회는 DB 요청을 공유하고 실패와 성공 뒤에는 새로 읽는다', async (t) => {
  let failed = true
  const read = t.mock.fn(async () => {
    if (failed) {
      throw new Error('synthetic database error')
    }

    return { windows: [] }
  })

  const routes = new NeopleMaintenanceController(read).routes()
  const concurrent = () => Promise.all([routes.request('/'), routes.request('/')])

  const failures = await concurrent()
  assert.deepEqual(
    failures.map((response) => response.status),
    [503, 503]
  )
  assert.equal(read.mock.callCount(), 1)

  failed = false
  const responses = await concurrent()
  assert.deepEqual(
    responses.map((response) => response.status),
    [200, 200]
  )
  assert.equal(read.mock.callCount(), 2)

  await routes.request('/')
  assert.equal(read.mock.callCount(), 3)
})

test('개발 API는 운영 일정을 먼저 받아 점검 시작부터 연장 종료 전까지 Neople을 호출하지 않는다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const requests: string[] = []
  const calls = t.mock.fn()
  const mockFetch: typeof fetch = async (input, init) => {
    if (input instanceof Request) {
      requests.push(new URL(input.url).hostname)

      return NativeResponse.json({ rows: [] })
    }

    requests.push(String(input))
    assert.equal(init?.method ?? 'GET', 'GET')
    assert.equal(init?.headers, undefined)
    assert.equal(init?.redirect, 'error')

    if (Date.now() === start) {
      return NativeResponse.json({ windows: [{ startsAt, endsAt }] })
    }

    if (Date.now() === start + 3000) {
      const extendedEnd = new Date(start + 4000)

      return NativeResponse.json({ windows: [{ startsAt, endsAt: extendedEnd }] })
    }

    return NativeResponse.json({ windows: [] })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration(deployment),
    testNeopleBudget(),
    calls,
    localStore
  )

  t.after(() => options.closeDatabase?.())
  assert.equal(options.readMaintenance, undefined)

  const search = options.search.searchCharacters
  await assert.rejects(search(query), { kind: 'unavailable' })
  t.mock.timers.tick(3000)
  await assert.rejects(search(query), { kind: 'unavailable' })
  const scheduleUrl = 'https://api.dfragon.com/neople/maintenance'
  assert.deepEqual(requests, [scheduleUrl, scheduleUrl])
  assert.equal(calls.mock.callCount(), 0)

  t.mock.timers.tick(1000)
  await search(query)
  assert.equal(calls.mock.callCount(), 1)
  assert.deepEqual(requests, [scheduleUrl, scheduleUrl, scheduleUrl, 'api.neople.co.kr'])
})

test('개발 API는 운영 일정 조회 실패, 잘못된 구간, 긴급점검 감지 시에도 차단한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const observedAt = new Date(start + 10000)
  const responses = [
    NativeResponse.json({ windows: [] }, { status: 503 }),
    NativeResponse.json({ windows: [{ startsAt: endsAt, endsAt: startsAt }] }),
    NativeResponse.json({ windows: [], observedAt }),
    NativeResponse.json({ windows: [] })
  ]

  const requests: string[] = []
  const mockFetch: typeof fetch = async (input) => {
    requests.push(input instanceof Request ? new URL(input.url).hostname : String(input))

    if (input instanceof Request) {
      return NativeResponse.json({ rows: [] })
    }

    const response = responses.shift()
    assert(response)

    return response
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration(deployment),
    testNeopleBudget(),
    undefined,
    localStore
  )

  t.after(() => options.closeDatabase?.())
  const search = options.search.searchCharacters

  for (const elapsed of [0, 5000, 5000, 599999]) {
    t.mock.timers.tick(elapsed)
    await assert.rejects(search(query), { kind: 'unavailable' })
  }

  assert.deepEqual(requests, Array(3).fill('https://api.dfragon.com/neople/maintenance'))
  t.mock.timers.tick(1)
  await search(query)
  assert.equal(requests.at(-1), 'api.neople.co.kr')
})

test('개발에서 먼저 감지한 DNF980은 개발 DB에만 남고 재시작 후에도 10분간 차단한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const configuration = await readRuntimeConfiguration(deployment)
  const store = localStore()
  const sent: string[] = []
  const mockFetch: typeof fetch = async (input, init) => {
    if (input instanceof Request) {
      sent.push(new URL(input.url).hostname)

      return NativeResponse.json({ error: { code: 'DNF980' } })
    }

    sent.push(`${init?.method ?? 'GET'} ${input}`)
    const observedAt = new Date(start - 600_000)

    return NativeResponse.json({ windows: [], observedAt })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const initial = createApiRuntimeOptions(configuration, testNeopleBudget(), undefined, () => store)

  try {
    await assert.rejects(initial.search.searchCharacters(query), { kind: 'unavailable' })
  } finally {
    await initial.closeDatabase?.()
  }

  assert.deepEqual((await store.read()).observedAt, new Date(start))
  const restarted = createApiRuntimeOptions(
    configuration,
    testNeopleBudget(),
    undefined,
    () => store
  )
  t.after(() => restarted.closeDatabase?.())
  t.mock.timers.tick(599_999)
  await assert.rejects(restarted.search.searchCharacters(query), { kind: 'unavailable' })
  const status = 'GET https://api.dfragon.com/neople/maintenance'
  assert.deepEqual(sent, [status, 'api.neople.co.kr', status])

  t.mock.timers.tick(1)
  await assert.rejects(restarted.search.searchCharacters(query), { kind: 'unavailable' })
  assert.deepEqual(sent, [status, 'api.neople.co.kr', status, status, 'api.neople.co.kr'])
})
