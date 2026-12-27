import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate, setTimeout as delay } from 'node:timers/promises'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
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
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration({
      PORT: '3000',
      NEOPLE_API_KEY: 'synthetic-key',
      DFRAGON_DEPLOYMENT: 'dev',
      DB_HOST: '127.0.0.1',
      DB_PORT: '5432',
      DB_NAME: 'dfragon_dev',
      DB_USERNAME: 'dfragon_dev_api',
      DB_PASSWORD: 'synthetic'
    }),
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
    await options.closeNeople?.()
    await options.closeDatabase?.()
  }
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
    budget,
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
  const options = createApiRuntimeOptions({ ...configuration, development: true }, budget)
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
  const options = createApiRuntimeOptions({ ...configuration, development: true }, budget)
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
