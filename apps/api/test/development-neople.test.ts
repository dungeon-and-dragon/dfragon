import { testNeopleBudget } from './fixtures/neople-budget.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate, setTimeout as delay } from 'node:timers/promises'
import { createNeopleClientForTest, createNeopleImageClient } from '@dfragon/neople'
import { NeopleMaintenance } from '@dfragon/server-core/application/neople-maintenance.js'
import { createDevelopmentNeopleScheduler } from '../src/runtime/development-neople.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

test('개발 검색과 초상화는 요청 간격과 본문을 받는 동시 호출 수, 대기열을 공유한다', {
  timeout: 5_000
}, async (t) => {
  const firstBodies = gate()
  const releaseBodies = gate()
  const starts: number[] = []
  let reading = 0
  const mockFetch: typeof fetch = async (request) => {
    if (request === 'https://api.dfragon.com/neople/maintenance') {
      return Response.json({ windows: [] })
    }

    assert(request instanceof Request)
    const { hostname } = new URL(request.url)
    assert(['api.neople.co.kr', 'img-api.neople.co.kr'].includes(hostname))
    const isImage = hostname === 'img-api.neople.co.kr'
    starts.push(Date.now())
    const body = new ReadableStream(
      {
        async pull(controller) {
          reading += 1
          if (reading === 2) {
            firstBodies.resolve()
          }
          await releaseBodies.promise
          controller.enqueue(new TextEncoder().encode(isImage ? 'fixture image' : '{"rows":[]}'))
          controller.close()
        }
      },
      { highWaterMark: 0 }
    )

    return new Response(body, {
      headers: { 'Content-Type': isImage ? 'image/png' : 'application/json' }
    })
  }
  t.mock.method(globalThis, 'fetch', mockFetch)
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic-key'
  })

  const options = createApiRuntimeOptions(
    { ...configuration, development: true },
    testNeopleBudget()
  )
  assert(options.fetchCharacterImage)
  const image = options.fetchCharacterImage
  const search = options.search.searchCharacters
  const identity = { serverId: 'cain', characterId: 'development-fixture' }
  const query = { serverId: 'cain', characterName: '합성', limit: 10 }
  const initial = [search(query), image(identity, t.signal)]
  const waiting = new AbortController()
  try {
    await firstBodies.promise
    const queued = Array.from({ length: 32 }, () => image(identity, waiting.signal))
    const settling = Promise.allSettled(queued)
    await assert.rejects(search(query), { kind: 'unavailable' })
    // 두 응답의 본문을 막아 둔 채 다음 요청을 보낼 수 있는 시간이 지나도록 기다린다.
    await delay(250, undefined, { signal: t.signal })
    assert.equal(starts.length, 2)
    waiting.abort()
    assert((await settling).every(({ status }) => status === 'rejected'))
    // 기존 본문을 받는 동안에도 취소된 대기 요청의 자리는 즉시 돌아온다.
    const resumed = Array.from({ length: 6 }, () => search(query))
    releaseBodies.resolve()
    await Promise.all([...initial, ...resumed])
    assert.equal(starts.length, 8)
    assert(starts[7] - starts[2] >= 990, '연속한 여섯 호출의 시작은 약 1초 이상 벌어져야 한다')
  } finally {
    waiting.abort()
    releaseBodies.resolve()
    await Promise.allSettled(initial)
    await options.closeDatabase?.()
  }
})

test('DNF980 이후 검색과 가격 조회를 막아도 이미지 요청은 계속 보낸다', async (t) => {
  const hosts: string[] = []
  const mockFetch: typeof fetch = async (input) => {
    assert(input instanceof Request)
    const { hostname } = new URL(input.url)
    hosts.push(hostname)

    if (hostname === 'img-api.neople.co.kr') {
      return new Response('image', { headers: { 'Content-Type': 'image/png' } })
    }

    return Response.json({ error: { code: 'DNF980' } })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'synthetic-key' }),
    testNeopleBudget()
  )

  const query = { serverId: 'cain', characterName: '합성', limit: 10 }
  const search = options.search.searchCharacters

  await assert.rejects(search(query), { kind: 'unavailable' })
  await assert.rejects(search(query), { kind: 'unavailable' })
  assert(options.soulPrices)
  await assert.rejects(options.soulPrices.fetchLowestListing('레어 소울 결정'), {
    kind: 'unavailable'
  })
  assert(options.fetchCharacterImage)
  const characterId = 'a'.repeat(32)
  const image = await options.fetchCharacterImage({ serverId: 'cain', characterId }, t.signal)

  assert.deepEqual(image, Buffer.from('image'))
  assert.deepEqual(hosts, ['api.neople.co.kr', 'img-api.neople.co.kr'])
})

test('큐 진입 후 점검 일정 갱신이 300ms 걸려도 JSON과 초상화 전송은 200ms 간격을 지킨다', {
  timeout: 5000
}, async (t) => {
  const updating = gate()
  const release = gate()
  let now = 0
  const maintenance = new NeopleMaintenance(
    {
      async read() {
        if (now > 0) {
          updating.resolve()
          await release.promise
        }

        return { windows: [] }
      },
      report: () => assert.fail()
    },
    () => now
  )

  await maintenance.refresh()

  const starts: number[] = []
  const hosts: string[] = []
  const mockFetch: typeof fetch = async (input) => {
    starts.push(performance.now())
    assert(input instanceof Request)
    const { hostname } = new URL(input.url)
    hosts.push(hostname)

    if (hostname === 'img-api.neople.co.kr') {
      return new Response('image', { headers: { 'Content-Type': 'image/png' } })
    }

    return Response.json({ rows: [] })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const schedule = createDevelopmentNeopleScheduler()
  const neople = createNeopleClientForTest('synthetic-key', { schedule, maintenance })
  const images = createNeopleImageClient(schedule)
  const identity = { serverId: 'cain', characterId: 'synthetic' }
  const pending = Promise.all([
    neople.multiItems(['a']),
    neople.multiItems(['b']),
    images.characterImage(identity, t.signal),
    neople.multiItems(['c'])
  ])

  // 요청들이 큐에 들어간 뒤 첫 fetch 전에 일정 캐시를 만료시킨다.
  now = 5000
  await updating.promise
  await delay(300, undefined, { signal: t.signal })
  release.resolve()
  await pending

  assert.deepEqual(hosts, [
    'api.neople.co.kr',
    'api.neople.co.kr',
    'img-api.neople.co.kr',
    'api.neople.co.kr'
  ])

  for (let index = 1; index < starts.length; index++) {
    const interval = starts[index] - starts[index - 1]
    assert(interval >= 200, `${hosts[index - 1]} → ${hosts[index]} 전송 간격 ${interval}ms`)
  }
})

test('큐에서 나온 JSON 요청이 점검으로 차단돼도 다음 초상화 요청을 시작한다', {
  timeout: 3000
}, async (t) => {
  const schedule = createDevelopmentNeopleScheduler()
  let blocked = false
  const neople = createNeopleClientForTest('synthetic-key', {
    maintenance: {
      refresh: () => undefined,
      isBlocked: () => blocked,
      observeMaintenance: () => assert.fail()
    },
    schedule
  })

  const images = createNeopleImageClient(schedule)
  const hosts: string[] = []
  const mockFetch: typeof fetch = async (input) => {
    assert(input instanceof Request)
    hosts.push(new URL(input.url).hostname)

    return new Response('image', { headers: { 'Content-Type': 'image/png' } })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const pending = neople.multiItems(['a'])
  const image = images.characterImage({ serverId: 'cain', characterId: 'synthetic' }, t.signal)
  blocked = true

  await assert.rejects(pending, { kind: 'unavailable' })
  await image
  assert.deepEqual(hosts, ['img-api.neople.co.kr'])
})

test('개발 API는 공유 허가를 기다린 뒤 실제 전송부터 초상화와 다음 검색을 200ms씩 띄운다', async (t) => {
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic'
  })
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  t.mock.method(performance, 'now', () => Date.now())
  let granted = 0
  const held = gate()
  const waiting = gate()
  const starts: number[] = []
  const budget = testNeopleBudget({
    async acquire() {
      waiting.resolve()
      await held.promise
      const token = String(++granted)

      return { decision: 'granted', token }
    }
  })
  const calls: string[] = []
  const options = createApiRuntimeOptions(
    { ...configuration, development: true },
    { ...budget, maintenance: new NeopleMaintenance() },
    (operation) => calls.push(operation)
  )
  t.after(() => options.closeNeople?.())
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    starts.push(Date.now())

    if (new URL(request.url).hostname === 'img-api.neople.co.kr') {
      return new Response('image', { headers: { 'Content-Type': 'image/png' } })
    }

    return Response.json({ rows: [] })
  })

  const query = { serverId: 'cain', characterName: '합성', limit: 10 }
  assert(options.fetchCharacterImage)
  const first = options.search.searchCharacters(query)
  const image = options.fetchCharacterImage({ serverId: 'cain', characterId: 'fixture' }, t.signal)
  const next = options.search.searchCharacters(query)
  await waiting.promise
  t.mock.timers.tick(700)
  await setImmediate()
  assert.deepEqual(starts, [])
  held.resolve()
  await first
  t.mock.timers.tick(199)
  await setImmediate()
  assert.deepEqual(starts, [700])
  t.mock.timers.tick(1)
  await image
  t.mock.timers.tick(200)
  await next
  assert.deepEqual(starts, [700, 900, 1100])
  assert.deepEqual(calls, ['searchCharacters', 'searchCharacters'])
  assert.equal(granted, 2)
})

test('개발 큐와 공유 예산의 대기 시간을 합쳐 10초가 되면 전송 없이 거절한다', async (t) => {
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic'
  })
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  t.mock.method(performance, 'now', () => Date.now())
  const waiting = gate()
  const release = gate()
  const events: string[] = []
  const budget = testNeopleBudget({
    async acquire() {
      waiting.resolve()
      await release.promise

      return { decision: 'granted', token: 'late' }
    },
    async record(_token, event) {
      events.push(event)

      return true
    }
  })
  const options = createApiRuntimeOptions(
    { ...configuration, development: true },
    { ...budget, maintenance: new NeopleMaintenance() }
  )
  t.after(() => options.closeNeople?.())
  const starts: string[] = []
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    starts.push(new URL(request.url).hostname)

    return new Response('image', { headers: { 'Content-Type': 'image/png' } })
  })
  assert(options.fetchCharacterImage)
  await options.fetchCharacterImage({ serverId: 'cain', characterId: 'fixture' }, t.signal)
  let settled = false
  const search = options.search.searchCharacters({
    serverId: 'cain',
    characterName: '합성',
    limit: 10
  })
  const rejected = assert.rejects(search, { kind: 'unavailable' }).then(() => {
    settled = true
  })
  t.mock.timers.tick(200)
  await waiting.promise
  await setImmediate()
  t.mock.timers.tick(9799)
  await setImmediate()
  assert.equal(settled, false)
  t.mock.timers.tick(1)
  await setImmediate()

  try {
    assert.equal(settled, true)
  } finally {
    release.resolve()
    await options.closeNeople?.()
  }

  await rejected
  assert.deepEqual(events, ['release'])
  assert.deepEqual(starts, ['img-api.neople.co.kr'])
})

test('개발 큐에서 꺼내 공유 허가를 기다리는 호출도 대기 상한 32건에 포함한다', {
  timeout: 3000
}, async (t) => {
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic'
  })
  const waiting = gate()
  const release = gate()
  const budget = testNeopleBudget({
    async acquire() {
      waiting.resolve()
      await release.promise

      return { decision: 'granted', token: 'pending' }
    }
  })
  const options = createApiRuntimeOptions(
    { ...configuration, development: true },
    { ...budget, maintenance: new NeopleMaintenance() }
  )
  const abort = new AbortController()
  const search = options.search.searchCharacters
  const query = { serverId: 'cain', characterName: '합성', limit: 10 }
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return Response.json({ rows: [] })
  })

  const requests = Promise.allSettled(Array.from({ length: 32 }, () => search(query, abort.signal)))

  try {
    await waiting.promise
    await assert.rejects(search(query, abort.signal), { kind: 'unavailable' })
  } finally {
    abort.abort()
    release.resolve()
    await options.closeNeople?.()
  }

  assert((await requests).every(({ status }) => status === 'rejected'))
  assert.equal(sent, 0)
})
