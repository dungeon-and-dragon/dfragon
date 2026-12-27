import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createNeopleBudget, createNeopleClientForTest } from '@dfragon/neople'

const empty = () => Response.json({ rows: [] })
const blocked = { kind: 'unavailable', keyUnavailable: true }

function sharedStore(t, concurrency = 2) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  const leases = new Map()
  let sequence = 0
  let nextStart = 0
  let cooldown = 0
  let rejected = false

  const store = {
    async acquire() {
      for (const [token, lease] of leases) {
        if (lease.expires <= Date.now()) {
          leases.delete(token)
        }
      }

      if (rejected) {
        return { decision: 'keyRejected' }
      }

      if (Date.now() < cooldown) {
        return { decision: 'rateLimited' }
      }

      if (
        Date.now() < nextStart ||
        leases.size >= concurrency ||
        [...leases.values()].some((lease) => !lease.started)
      ) {
        return { decision: 'wait', waitMs: 10 }
      }

      const token = String(++sequence)
      leases.set(token, { expires: Date.now() + 30_000, started: false })

      return { decision: 'granted', token }
    },
    async record(token, event) {
      const lease = leases.get(token)

      if (!lease) {
        return false
      }

      switch (event) {
        case 'confirm':
          return !rejected && Date.now() >= cooldown
        case 'started':
          lease.started = true
          nextStart = Date.now() + 100
          break
        case 'release':
          leases.delete(token)
          break
        case 'rateLimited':
          cooldown = Date.now() + 60_000
          break
        case 'keyRejected':
          rejected = true
          break
        default:
          throw new Error('Unexpected lease event')
      }

      return true
    }
  }

  return { store, leases }
}

function client(store, fetch, maintenance) {
  const budget = createNeopleBudget(store)

  return createNeopleClientForTest('synthetic-key', { budget, fetch, maintenance })
}

async function tick(t, ms) {
  t.mock.timers.tick(ms)
  await setImmediate()
}

test('세 클라이언트가 초당 10건의 간격과 본문 수신 상한 2건을 함께 지킨다', async (t) => {
  const { store, leases } = sharedStore(t)
  const release = Promise.withResolvers()
  const starts = []
  const fetch = async () => {
    starts.push(Date.now())
    const body = new ReadableStream(
      {
        async pull(controller) {
          await release.promise
          controller.enqueue(new TextEncoder().encode('{"rows":[]}'))
          controller.close()
        }
      },
      { highWaterMark: 0 }
    )

    return new Response(body)
  }
  const requests = [client(store, fetch), client(store, fetch), client(store, fetch)].map(
    (service) => service.multiItems(['synthetic'])
  )

  await setImmediate()
  await tick(t, 100)
  await tick(t, 100)
  assert.deepEqual(starts, [0, 100])
  assert.equal(leases.size, 2)
  release.resolve()
  await setImmediate()
  await tick(t, 10)
  await Promise.all(requests)
  assert.deepEqual(starts, [0, 100, 210])
  assert.equal(leases.size, 0)
})

test('대기 취소와 본문 오류, 연결 종료 뒤에 전송 가능 수를 복원한다', async (t) => {
  const { store, leases } = sharedStore(t, 1)
  const abort = new AbortController()
  const blockedFetch = client(
    store,
    async (request) =>
      new Promise((_, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason), {
          once: true
        })
      })
  )
  const first = assert.rejects(blockedFetch.multiItems(['a'], abort.signal), { kind: 'api' })
  await setImmediate()
  const waiting = new AbortController()
  let sent = 0
  const failing = client(store, async () => {
    sent++
    const body = new ReadableStream({
      pull(controller) {
        controller.error(new Error('broken'))
      }
    })

    return new Response(body)
  })
  const queued = assert.rejects(failing.multiItems(['b'], waiting.signal), { kind: 'api' })
  await setImmediate()
  waiting.abort()
  await queued
  assert.equal(leases.size, 1)
  assert.equal(sent, 0)
  abort.abort()
  await first
  assert.equal(leases.size, 0)
  await tick(t, 100)
  await assert.rejects(failing.multiItems(['c']), { kind: 'api' })
  assert.equal(sent, 1)
  assert.equal(leases.size, 0)
})

test('429로 기존 대기를 차단하고 늦게 온 API002부터 60초 뒤에 전송을 분산한다', async (t) => {
  const { store, leases } = sharedStore(t)
  const firstResponse = Promise.withResolvers()
  const secondResponse = Promise.withResolvers()
  const first = client(store, () => firstResponse.promise)
  const second = client(store, () => secondResponse.promise)
  const starts = []
  const fetch = async () => {
    starts.push(Date.now())

    return empty()
  }
  const third = client(store, fetch)
  const a = assert.rejects(first.multiItems(['a']), { kind: 'unavailable' })
  await setImmediate()
  await tick(t, 100)
  const b = assert.rejects(second.multiItems(['b']), { kind: 'unavailable' })
  await setImmediate()
  const queued = assert.rejects(third.multiItems(['c']), blocked)
  await setImmediate()
  firstResponse.resolve(new Response(null, { status: 429 }))
  await a
  await tick(t, 10)
  await queued
  await tick(t, 990)
  secondResponse.resolve(Response.json({ error: { code: 'API002' } }))
  await b
  assert.equal(leases.size, 0)
  await tick(t, 59_999)
  await assert.rejects(third.multiItems(['d']), blocked)
  assert.deepEqual(starts, [])
  await tick(t, 1)
  const resumed = [third, client(store, fetch), client(store, fetch)].map((service) =>
    service.multiItems(['e'])
  )
  await setImmediate()
  await tick(t, 100)
  await tick(t, 100)
  await Promise.all(resumed)
  assert.deepEqual(starts, [61_100, 61_200, 61_300])
})

test('점검 차단과 인증 거절은 독립적이고 새 클라이언트에서도 키 차단이 남는다', async (t) => {
  const { store, leases } = sharedStore(t)
  const denied = client(store, async () => new Response(null, { status: 403 }))
  await assert.rejects(denied.multiItems(['a']), { kind: 'api' })
  await tick(t, 120_000)
  let maintenance = true
  let sent = 0
  const service = client(
    store,
    async () => {
      sent++

      return empty()
    },
    { refresh() {}, isBlocked: () => maintenance, observeMaintenance() {} }
  )

  await assert.rejects(service.multiItems(['b']), { blockedBy: 'maintenance' })
  maintenance = false
  await assert.rejects(service.multiItems(['c']), blocked)
  assert.equal(sent, 0)
  assert.equal(leases.size, 0)
})

test('조정 중 점검이 시작되면 허가를 반환하고 전송 시작을 기록하지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  let maintenance = false
  let sent = 0
  const service = client(
    store,
    async () => {
      sent++

      return empty()
    },
    {
      refresh() {
        maintenance = leases.size > 0
      },
      isBlocked: () => maintenance,
      observeMaintenance() {}
    }
  )

  await assert.rejects(service.multiItems(['a']), { blockedBy: 'maintenance' })
  assert.equal(leases.size, 0)
  assert.equal(sent, 0)
  await client(store, empty).multiItems(['b'])
})

test('503 단독 응답과 잘못된 ID, timeout은 다른 클라이언트를 중단하지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  const unavailable = client(store, async () => new Response(null, { status: 503 }))
  const invalid = client(store, async () => Response.json({ error: { code: 'DNF001' } }))
  const slow = client(store, () => new Promise(() => {}))

  await assert.rejects(unavailable.multiItems(['a']), { kind: 'unavailable' })
  await tick(t, 100)
  await assert.rejects(invalid.multiItems(['b']), { kind: 'api' })
  await tick(t, 100)
  const failure = assert.rejects(slow.multiItems(['c']), { kind: 'timeout' })
  await setImmediate()
  await tick(t, 10_000)
  await failure
  assert.equal(leases.size, 0)
  await client(store, empty).multiItems(['d'])
})

test('프로세스 종료로 남은 lease가 만료된 뒤 늦은 반환은 다른 요청을 풀지 않는다', async (t) => {
  const { store, leases } = sharedStore(t, 1)
  const abandoned = await createNeopleBudget(store).acquire(t.signal)
  abandoned.started()
  await tick(t, 30_000)
  const next = await createNeopleBudget(store).acquire(t.signal)
  await abandoned.release()
  await abandoned.release()
  assert.equal(leases.size, 1)
  await next.release()
  assert.equal(leases.size, 0)
})

test('조정 DB 장애와 마지막 확인 거부 때 로컬 전송으로 우회하지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  let sent = 0
  const fetch = async () => {
    sent++

    return empty()
  }
  const unavailable = client(
    {
      ...store,
      async acquire() {
        throw new Error('synthetic')
      }
    },
    fetch
  )
  const refused = client(
    {
      ...store,
      record: async (token, event) => event !== 'confirm' && store.record(token, event)
    },
    fetch
  )

  for (const service of [unavailable, refused]) {
    await assert.rejects(service.multiItems(['a']), {
      kind: 'unavailable',
      blockedBy: 'coordination'
    })
  }
  assert.equal(sent, 0)
  assert.equal(leases.size, 0)
})

test('한 클라이언트 안에서 앞 요청이 전송을 기다리는 동안 뒷 요청만 취소할 수 있다', async (t) => {
  const { store, leases } = sharedStore(t, 1)
  const held = await createNeopleBudget(store).acquire(t.signal)
  const waiting = new AbortController()
  const sent = []
  const service = client(store, async (request) => {
    sent.push(new URL(request.url).searchParams.get('itemIds'))

    return empty()
  })

  const first = service.multiItems(['first'])
  const cancelled = assert.rejects(service.multiItems(['second'], waiting.signal), { kind: 'api' })
  await setImmediate()
  waiting.abort()
  await cancelled
  assert.deepEqual(sent, [])
  await held.release()
  await tick(t, 10)
  await first
  assert.deepEqual(sent, ['first'])
  assert.equal(leases.size, 0)
})

test('응답 헤더에서 확인한 429는 본문 오류가 나기 전부터 다른 서비스에 적용한다', async (t) => {
  const { store } = sharedStore(t)
  const reading = Promise.withResolvers()
  const broken = Promise.withResolvers()
  const service = client(store, async () => {
    const body = new ReadableStream(
      {
        async pull(controller) {
          reading.resolve()
          await broken.promise
          controller.error(new Error('broken'))
        }
      },
      { highWaterMark: 0 }
    )

    return new Response(body, { status: 429 })
  })

  const failure = assert.rejects(service.multiItems(['a']), { kind: 'api', upstream: undefined })
  await reading.promise
  await tick(t, 200)
  await assert.rejects(client(store, empty).multiItems(['b']), blocked)
  broken.resolve()
  await failure
  await tick(t, 59_800)
  await client(store, empty).multiItems(['c'])
})

test('중단 신호를 저장하지 못한 프로세스는 후속 요청을 보내지 않는다', async (t) => {
  const { store } = sharedStore(t)
  let sent = 0
  const service = client(
    {
      ...store,
      record: async (token, event) => event !== 'keyRejected' && store.record(token, event)
    },
    async () => {
      sent++

      return Response.json({ error: { code: 'API003' } })
    }
  )

  await assert.rejects(service.multiItems(['a']), { kind: 'internal' })
  await tick(t, 90_000)
  await assert.rejects(service.multiItems(['b']), { blockedBy: 'coordination' })
  assert.equal(sent, 1)
})

test('시작 확인에 실패하면 lease가 만료되기 전에 다음 요청을 허용하지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  const broken = client(
    {
      ...store,
      record: async (token, event) => event !== 'started' && store.record(token, event)
    },
    empty
  )

  await broken.multiItems(['a'])
  assert.equal(leases.size, 1)
  const waiting = client(store, empty)
  const queued = assert.rejects(waiting.multiItems(['b']), {
    kind: 'unavailable',
    blockedBy: 'queueTimeout'
  })

  await setImmediate()
  await tick(t, 10_000)
  await queued
  await tick(t, 20_000)
  await waiting.multiItems(['c'])
  assert.equal(leases.size, 0)
})
