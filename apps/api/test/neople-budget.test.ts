import { NeopleMaintenance } from '@dfragon/server-core/application/neople-maintenance.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { neopleCharacterImageUrl } from '@dfragon/neople'
import {
  CharacterSearchService,
  emptyCharacterSearchRepository
} from '../src/application/character-search/index.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'

const NativeResponse = globalThis.Response
const localFetch = globalThis.fetch
const environment = { PORT: '3000', NEOPLE_API_KEY: 'synthetic-key' }
const identity = { serverId: 'cain', characterId: 'fixture' }
const query = { characterName: '합성', serverId: 'cain', limit: 10 }

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

for (const development of [false, true]) {
  test(`${development ? '개발' : '운영'} API의 검색, 상세, 아이템, 인증, 경매와 상점 조회가 중단을 공유한다`, async (t) => {
    const configuration = await readRuntimeConfiguration({
      ...environment,
      DB_HOST: '127.0.0.1',
      DB_PORT: '5432',
      DB_NAME: 'dfragon_dev',
      DB_USERNAME: 'dfragon_dev_api',
      DB_PASSWORD: 'synthetic',
      DISCORD_CLIENT_ID: '123',
      DISCORD_CLIENT_SECRET: 'synthetic',
      DISCORD_WEB_ORIGIN: 'https://example.test'
    })
    let attempts = 0
    let sent = 0
    const budget = testNeopleBudget({
      async acquire() {
        attempts++

        if (attempts > 1) {
          return { decision: 'keyRejected' }
        }

        return { decision: 'granted', token: 'one' }
      }
    })
    const options = createApiRuntimeOptions(
      { ...configuration, development },
      { ...budget, maintenance: new NeopleMaintenance() }
    )
    t.after(() => options.closeDatabase?.())
    t.after(() => options.closeNeople?.())
    t.mock.method(globalThis, 'fetch', async () => {
      sent++

      return NativeResponse.json({
        ...identity,
        characterName: '합성',
        adventureName: '합성모험단',
        fame: 123,
        jobName: '합성',
        equipment: [{ slotId: 'WEAPON', itemId: 'worn' }],
        setItemInfo: []
      })
    })

    assert(options.adventureVerification && options.soulPrices && options.details.fetchSection)
    const fetchEquipment = options.adventureVerification.fetchEquipment
    const worn = await fetchEquipment(identity, t.signal)
    assert.equal(worn?.equipment.get('WEAPON'), 'worn')
    await assert.rejects(fetchEquipment(identity, t.signal), { kind: 'equipmentUnavailable' })
    await assert.rejects(options.search.searchCharacters(query), { kind: 'unavailable' })
    await assert.rejects(options.details.fetchSection(identity, 'basic', t.signal), {
      kind: 'unavailable'
    })
    await assert.rejects(options.soulPrices.fetchLowestListing('item'), { kind: 'unavailable' })
    await assert.rejects(options.todayGrade.fetchShopGrade('item', t.signal), {
      kind: 'unavailable'
    })
    const items = await options.details.catalog.load(['item'], t.signal)
    assert.equal(items.get('item')?.status, 'unavailable')
    assert.equal(sent, 1)
    assert.equal(attempts, 7)
  })
}

test('조정 DB 장애 때 검색은 저장 결과를 쓰고 저장분이 없거나 후보 검색이면 503을 반환한다', async (t) => {
  const configuration = await readRuntimeConfiguration(environment)
  const budget = testNeopleBudget({
    async acquire() {
      throw new Error('synthetic outage')
    }
  })
  const options = createApiRuntimeOptions(configuration, budget)
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return NativeResponse.json({ rows: [] })
  })
  const { app } = await createApiHttpApp({
    ...options,
    search: {
      ...options.search,
      searchStoredCharacters: async ({ characterName }) => {
        if (characterName === 'stored') {
          return [{ ...identity, characterName, fame: 100, jobName: null, jobGrowName: null }]
        }

        return []
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const stored = await localFetch(origin + '/characters?characterName=stored')
  assert.equal(stored.status, 200)
  assert.equal((await stored.json()).rows[0].characterId, identity.characterId)

  for (const path of [
    '/characters?characterName=missing',
    '/characters/candidates?characterName=stored'
  ]) {
    const response = await localFetch(origin + path)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'NEOPLE_UNAVAILABLE')
  }
  assert.equal(sent, 0)
})

test('예산 대기 중 한 후보 요청만 취소하면 다른 대기자의 조회는 한 번 전송한다', async (t) => {
  const configuration = await readRuntimeConfiguration(environment)
  const waiting = gate()
  const release = gate()
  const budget = testNeopleBudget({
    async acquire() {
      waiting.resolve()
      await release.promise

      return { decision: 'granted', token: 'shared' }
    }
  })
  const options = createApiRuntimeOptions(configuration, budget)
  t.after(() => options.closeNeople?.())
  const search = new CharacterSearchService(
    emptyCharacterSearchRepository,
    options.search.searchCharacters,
    neopleCharacterImageUrl
  )
  t.after(() => search.close())
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return NativeResponse.json({ rows: [] })
  })

  const disconnect = new AbortController()
  const first = assert.rejects(search.candidates(query, disconnect.signal), { name: 'AbortError' })
  await waiting.promise
  const second = search.candidates(query, t.signal)
  disconnect.abort()
  await first
  release.resolve()
  assert.equal((await second).source, 'shared')
  assert.equal(sent, 1)
})

test('마지막 검색 대기자가 떠나면 뒤늦게 받은 허가를 반환하고 전송하지 않는다', async (t) => {
  const configuration = await readRuntimeConfiguration(environment)
  const waiting = gate()
  const release = gate()
  const returned = gate()
  const budget = testNeopleBudget({
    async acquire() {
      waiting.resolve()
      await release.promise

      return { decision: 'granted', token: 'cancelled' }
    },
    async record(_token, event) {
      if (event === 'release') {
        returned.resolve()
      }

      return true
    }
  })
  const options = createApiRuntimeOptions(configuration, budget)
  t.after(() => options.closeNeople?.())
  const search = new CharacterSearchService(
    emptyCharacterSearchRepository,
    options.search.searchCharacters,
    neopleCharacterImageUrl
  )
  t.after(() => search.close())
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return NativeResponse.json({ rows: [] })
  })
  const disconnect = new AbortController()
  const first = assert.rejects(search.candidates(query, disconnect.signal), { name: 'AbortError' })
  await waiting.promise
  disconnect.abort()
  await first
  release.resolve()
  await returned.promise
  assert.equal(sent, 0)
})

test('앱 종료는 HTTP 응답 밖에서 진행 중인 허가 반환도 기다린 다음 조정 DB를 닫는다', {
  timeout: 3000
}, async (t) => {
  const configuration = await readRuntimeConfiguration(environment)
  const releasing = gate()
  const release = gate()
  const events: string[] = []
  const connection = testNeopleBudget({
    async record(_token, event) {
      if (event === 'release') {
        releasing.resolve()
        await release.promise
        events.push('released')
      }

      return true
    }
  })
  const options = createApiRuntimeOptions(configuration, {
    budget: connection.budget,
    async close() {
      events.push('closing')
      await connection.close()
    }
  })
  const { app } = await createApiHttpApp(options)
  t.mock.method(globalThis, 'fetch', async () => NativeResponse.json({ rows: [] }))
  const search = options.search.searchCharacters(query)
  await releasing.promise
  const closing = app.close()
  await setImmediate()
  assert.deepEqual(events, [])
  release.resolve()
  await Promise.all([search, closing])
  assert.deepEqual(events, ['released', 'closing'])
})

test('전송 직전 점검이 시작되면 허가를 반환하고 실제로 보낸 검색만 기록한다', async (t) => {
  const configuration = await readRuntimeConfiguration(environment)
  let blocked = false
  let releases = 0
  const budget = testNeopleBudget({
    async record(_token, event) {
      if (event === 'confirm' && releases === 0) {
        blocked = true
      }

      if (event === 'release') {
        releases++
      }

      return true
    }
  })
  const maintenance = {
    refresh() {
      return undefined
    },
    isBlocked: () => blocked,
    observeMaintenance() {}
  }
  const calls: string[] = []
  const options = createApiRuntimeOptions(configuration, { ...budget, maintenance }, (operation) =>
    calls.push(operation)
  )
  t.after(() => options.closeNeople?.())
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return NativeResponse.json({ rows: [] })
  })

  await assert.rejects(options.search.searchCharacters(query), { kind: 'unavailable' })
  assert.equal(releases, 1)
  blocked = false
  await options.search.searchCharacters(query)
  assert.equal(releases, 2)
  assert.equal(sent, 1)
  assert.deepEqual(calls, ['searchCharacters'])
})

test('검색 HTTP 연결이 예산 대기 중에 끊기면 전송하지 않고 늦게 받은 허가를 반환한다', {
  timeout: 3000
}, async (t) => {
  const waiting = gate()
  const release = gate()
  const returned = gate()
  const disconnected = gate()
  const configuration = await readRuntimeConfiguration(environment)
  const connection = testNeopleBudget({
    async acquire() {
      waiting.resolve()
      await release.promise

      return { decision: 'granted', token: 'cancelled' }
    },
    async record(_token, event) {
      if (event === 'release') {
        returned.resolve()
      }

      return true
    }
  })
  const options = createApiRuntimeOptions(configuration, connection)
  const { app } = await createApiHttpApp({
    ...options,
    search: {
      searchCharacters: (input, signal) => {
        signal?.addEventListener('abort', disconnected.resolve, { once: true })

        return options.search.searchCharacters(input, signal)
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(async () => {
    release.resolve()
    await app.close()
  })
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const abort = new AbortController()
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return NativeResponse.json({ rows: [] })
  })

  const response = localFetch(origin + '/characters?characterName=test', { signal: abort.signal })
  await waiting.promise
  abort.abort()
  await assert.rejects(response, { name: 'AbortError' })
  await disconnected.promise
  release.resolve()
  await returned.promise
  assert.equal(sent, 0)
})

test('429 보고가 먼저 실패해도 앱 종료는 전송 시작 기록을 기다리고 lease는 반환하지 않는다', {
  timeout: 3000
}, async (t) => {
  const configuration = await readRuntimeConfiguration(environment)
  const reportFailed = gate()
  const finishDispatch = gate()
  const events: string[] = []
  const connection = testNeopleBudget({
    async record(_token, event) {
      if (event === 'dispatched') {
        await finishDispatch.promise
      }

      events.push(event)

      return true
    },
    async report() {
      reportFailed.resolve()

      return false
    }
  })
  const options = createApiRuntimeOptions(configuration, {
    budget: connection.budget,
    async close() {
      await connection.close()
      events.push('disconnected')
    }
  })
  const { app } = await createApiHttpApp(options)
  t.mock.method(globalThis, 'fetch', async () => new NativeResponse(null, { status: 429 }))

  const search = assert.rejects(options.search.searchCharacters(query), { kind: 'unavailable' })
  await reportFailed.promise
  await setImmediate()
  const closing = app.close()

  try {
    await setImmediate()
    assert.deepEqual(events, ['confirm'])
  } finally {
    finishDispatch.resolve()
    await Promise.all([search, closing])
  }

  assert.deepEqual(events, ['confirm', 'dispatched', 'disconnected'])
})
