import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import {
  createNeopleBudget,
  createNeopleClientForTest,
  type NeopleBudgetStore,
  startNeopleRequestLog
} from '@dfragon/neople'
import { createNeopleCharacterTimeline } from '@dfragon/server-core/infrastructure/neople/index.js'
import { createWorkerNeople } from '../src/runtime/worker-neople.js'
import { readCollectorConfiguration } from '../src/runtime/collector-configuration.js'

const configuration = readCollectorConfiguration({
  CHARACTER_IMPORT_FILES: '/synthetic/characters',
  CHARACTER_COLLECTOR_REQUESTS_PER_SECOND: '120',
  CHARACTER_COLLECTOR_CONCURRENCY: '2',
  NEOPLE_API_KEY: 'synthetic',
  DB_HOST: '127.0.0.1',
  DB_PORT: '1',
  DB_NAME: 'synthetic',
  DB_USERNAME: 'synthetic',
  DB_PASSWORD: 'synthetic'
})
const noMaintenance = { read: async () => ({ windows: [] }), report: async () => {} }
const identity = { serverId: 'cain', characterId: 'synthetic' }

function timelineRange() {
  const start = new Date(0)
  const end = new Date(60_000)

  return { start, end }
}

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { resolve, promise }
}

function shared(t: TestContext) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  t.mock.method(performance, 'now', () => Date.now())
  let grants = 0
  let rejected = false
  let until = 0
  const events: string[] = []
  const store: NeopleBudgetStore = {
    async acquire() {
      if (rejected) {
        return { decision: 'keyRejected' }
      }

      if (until > Date.now()) {
        return { decision: 'rateLimited' }
      }

      const token = String(++grants)

      return { decision: 'granted', token }
    },
    async report({ reason }) {
      if (reason === 'keyRejected') {
        rejected = true
      } else {
        until = Date.now() + 60_000
      }

      return true
    },
    async record(token, event) {
      events.push(token + '/' + event)

      return event !== 'confirm' || (!rejected && until <= Date.now())
    }
  }
  const log = startNeopleRequestLog('worker', () => {})
  t.after(log.stop)
  const budget = createNeopleBudget(store)
  const connection = {
    budget,
    async close() {
      await budget.close()
      events.push('closed')
    }
  }

  return {
    store,
    events,
    log,
    connection,
    count: () => grants,
    recover: () => {
      rejected = false
    }
  }
}

async function tick(t: TestContext, ms: number) {
  t.mock.timers.tick(ms)
  await setImmediate()
}

test('공유 허가가 늦어져도 실제 전송은 20ms 이상 띄우고 대기 중인 타임라인부터 한 번씩 보낸다', async (t) => {
  const { store, log, connection, count } = shared(t)
  const original = store.acquire
  const held = gate()
  store.acquire = async () => {
    await held.promise

    return original()
  }
  const requests = await createWorkerNeople(configuration, log, connection, noMaintenance)
  t.after(requests.close)
  const starts: [number, string][] = []
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    const path = new URL(request.url).pathname
    starts.push([Date.now(), path])

    return Response.json(path.endsWith('/timeline') ? { timeline: { rows: [] } } : { rows: [] })
  })

  const first = requests.neople.multiItems(['first'])
  const second = requests.neople.multiItems(['second'])
  const priority = requests.priorityNeople.characterTimeline(identity, { next: 'page' })
  await tick(t, 500)
  assert.equal(count(), 0)
  held.resolve()
  await first
  await tick(t, 19)
  assert.equal(count(), 1)
  await tick(t, 1)
  await priority
  await tick(t, 20)
  await second
  assert.equal(count(), 3)
  assert.deepEqual(starts, [
    [500, '/df/multi/items'],
    [520, '/df/servers/cain/characters/synthetic/timeline'],
    [540, '/df/multi/items']
  ])
})

test('API의 키 거절은 worker의 전송 확정 전에 반영되고 운영자 복구 뒤에도 점검은 유지된다', async (t) => {
  const { store, log, connection, recover, events } = shared(t)
  const confirming = gate()
  const finish = gate()
  const record = store.record
  store.record = async (token, event) => {
    if (token === '1' && event === 'confirm') {
      confirming.resolve()
      await finish.promise
    }

    return record(token, event)
  }
  let maintenance = false
  const startsAt = new Date(0)
  const endsAt = new Date(180_000)
  const requests = await createWorkerNeople(configuration, log, connection, {
    read: async () => ({
      windows: maintenance ? [{ startsAt, endsAt }] : []
    }),
    report: async () => {}
  })
  t.after(requests.close)
  const apiBudget = createNeopleBudget(store)
  t.after(apiBudget.close)
  const api = createNeopleClientForTest('synthetic', {
    budget: apiBudget,
    fetch: async () => new Response(null, { status: 403 })
  })
  const sent = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ timeline: { rows: [] } })
  )
  const timeline = createNeopleCharacterTimeline(requests.priorityNeople)
  const range = timelineRange()
  const blocked = assert.rejects(timeline(identity, range), { keyUnavailable: true })
  await confirming.promise
  await assert.rejects(api.multiItems(['a']), { kind: 'api' })
  finish.resolve()
  await blocked
  assert(!events.includes('1/dispatched'))
  assert(events.includes('1/release'))
  await tick(t, 61_000)
  await assert.rejects(timeline(identity, range), { keyUnavailable: true })
  maintenance = true
  recover()
  await tick(t, 5000)
  await assert.rejects(timeline(identity, range), { keyUnavailable: true })
  assert.equal(sent.mock.callCount(), 0)
  maintenance = false
  await tick(t, 5000)
  await timeline(identity, range)
  assert.equal(sent.mock.callCount(), 1)
})

test('worker의 429 헤더 뒤 본문이 끊겨도 타임라인을 보존하고 API도 60초간 중단한다', async (t) => {
  const { store, log, connection } = shared(t)
  const requests = await createWorkerNeople(configuration, log, connection, noMaintenance)
  t.after(requests.close)
  t.mock.method(globalThis, 'fetch', async () => {
    const body = new ReadableStream({
      pull(controller) {
        controller.error(new Error('broken'))
      }
    })

    return new Response(body, { status: 429 })
  })
  const sent = t.mock.fn(async () => Response.json({ rows: [] }))
  const apiBudget = createNeopleBudget(store)
  t.after(apiBudget.close)
  const api = createNeopleClientForTest('synthetic', { budget: apiBudget, fetch: sent })
  const timeline = createNeopleCharacterTimeline(requests.priorityNeople)
  const range = timelineRange()
  await assert.rejects(timeline(identity, range), { keyUnavailable: true })
  await tick(t, 59_999)
  await assert.rejects(api.multiItems(['x']), { keyUnavailable: true })
  assert.equal(sent.mock.callCount(), 0)
  await tick(t, 1)
  await api.multiItems(['y'])
  assert.equal(sent.mock.callCount(), 1)
})

test('종료하면 대기 요청은 보내지 않고 진행 중인 본문과 lease 반환 뒤 조정 DB를 닫는다', async (t) => {
  const { log, connection, events, count } = shared(t)
  const requests = await createWorkerNeople(configuration, log, connection, noMaintenance)
  const reading = gate()
  const release = gate()
  t.mock.method(globalThis, 'fetch', async () => {
    const body = new ReadableStream(
      {
        async pull(controller) {
          reading.resolve()
          await release.promise
          controller.enqueue(new TextEncoder().encode('{"rows":[]}'))
          controller.close()
        }
      },
      { highWaterMark: 0 }
    )

    return new Response(body)
  })

  const first = requests.neople.multiItems(['a'])
  await reading.promise
  const second = assert.rejects(requests.priorityNeople.multiItems(['b']), { keyUnavailable: true })
  const closing = requests.close()
  await setImmediate()
  assert.deepEqual(events, ['1/confirm', '1/dispatched'])
  release.resolve()
  await Promise.all([first, second, closing])
  assert.equal(count(), 1)
  assert.deepEqual(events, ['1/confirm', '1/dispatched', '1/release', 'closed'])
})

test('점검 때 정오 작업은 전송 큐 밖에서 기다리고 타임라인은 즉시 중단해 행을 되돌릴 수 있다', async (t) => {
  const { log, connection, count } = shared(t)
  const requests = await createWorkerNeople(configuration, log, connection, noMaintenance)
  t.after(requests.close)
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    if (sent === 1) {
      return Response.json({ error: { code: 'DNF980' } })
    }

    return Response.json({ rows: [] })
  })
  const batch = requests.neople.multiItems(['a'])
  await setImmediate()
  const timeline = createNeopleCharacterTimeline(requests.priorityNeople)
  const range = timelineRange()

  await assert.rejects(timeline(identity, range), { keyUnavailable: true })
  assert.equal(count(), 1)
  await tick(t, 600_000)
  await batch
  assert.equal(count(), 2)
  assert.equal(sent, 2)
})

test('조정 DB가 응답하지 않으면 타임라인을 중단하고 실패 집계나 실제 호출을 늘리지 않는다', async (t) => {
  const { log, connection, store } = shared(t)
  store.acquire = async () => {
    throw new Error('synthetic database outage')
  }
  const requests = await createWorkerNeople(configuration, log, connection, noMaintenance)
  t.after(requests.close)
  const sent = t.mock.method(globalThis, 'fetch', async () => Response.json({ rows: [] }))
  const timeline = createNeopleCharacterTimeline(requests.priorityNeople)
  const range = timelineRange()

  await assert.rejects(timeline(identity, range), { kind: 'unavailable', keyUnavailable: true })
  await assert.rejects(requests.neople.characterBasic(identity), { kind: 'unavailable' })
  assert.equal(sent.mock.callCount(), 0)
  assert.equal(requests.drainFailures(), '')
})
