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
    async report({ reason }) {
      if (reason === 'rateLimited') {
        cooldown = Date.now() + 60_000
      } else if (reason === 'keyRejected') {
        rejected = true
      } else {
        throw new Error('Unknown stop reason')
      }

      return true
    },
    async record(token, event) {
      const lease = leases.get(token)

      if (!lease) {
        return false
      }

      switch (event) {
        case 'confirm':
          if (lease.confirmed || rejected || Date.now() < cooldown) {
            return false
          }

          lease.confirmed = true
          nextStart = Date.now() + 100

          return true
        case 'dispatched':
          lease.started = true
          nextStart = Date.now() + 100
          break
        case 'release':
          leases.delete(token)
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
  await abandoned.confirm()
  abandoned.dispatched()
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
      report: async () => false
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
      record: async (token, event) => event !== 'dispatched' && store.record(token, event)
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

for (const [status, expected] of [
  [429, 'rateLimited'],
  [403, 'keyRejected']
]) {
  test(`HTTP ${status} 기록 실패 후 새 전송 없이 재시도해 다른 서비스와 재시작한 클라이언트도 막는다`, async (t) => {
    const { store } = sharedStore(t)
    let online = false
    let sent = 0
    const reports = []
    const service = client(
      {
        ...store,
        async report(signal) {
          reports.push(signal)
          if (!online) {
            throw new Error('synthetic database failure')
          }

          return store.report(signal)
        }
      },
      async () => {
        sent++

        return new Response(null, { status })
      }
    )

    await assert.rejects(service.multiItems(['a']))
    await tick(t, 31_000)
    await assert.rejects(service.multiItems(['b']), { blockedBy: 'coordination' })
    assert.equal(sent, 1)
    online = true
    await tick(t, 1000)
    await assert.rejects(client(store, empty).multiItems(['c']), blocked)
    await assert.rejects(client(store, empty).multiItems(['d']), blocked)
    assert.equal(reports[0].reason, expected)
    assert.equal(new Set(reports.map(({ id }) => id)).size, 1)
    await tick(t, 60_000)

    if (status === 403) {
      await assert.rejects(client(store, empty).multiItems(['e']), blocked)
    } else {
      await assert.rejects(service.multiItems(['e']), {
        kind: 'unavailable',
        keyUnavailable: false
      })
      assert.equal(sent, 2)
    }
  })
}

test('429 헤더보다 5초 늦게 받은 API002는 같은 응답이어도 중단을 5초 연장한다', async (t) => {
  const { store } = sharedStore(t)
  const reading = Promise.withResolvers()
  const release = Promise.withResolvers()
  const service = client(store, async () => {
    const body = new ReadableStream(
      {
        async pull(controller) {
          reading.resolve()
          await release.promise
          controller.enqueue(new TextEncoder().encode('{"error":{"code":"API002"}}'))
          controller.close()
        }
      },
      { highWaterMark: 0 }
    )

    return new Response(body, { status: 429 })
  })
  const request = assert.rejects(service.multiItems(['a']), { kind: 'unavailable' })
  await reading.promise
  await tick(t, 5000)
  await assert.rejects(client(store, empty).multiItems(['b']), blocked)
  release.resolve()
  await request
  await tick(t, 59_999)
  await assert.rejects(client(store, empty).multiItems(['c']), blocked)
  await tick(t, 1)
  await client(store, empty).multiItems(['d'])
})

test('허가 후 점검을 갱신하는 사이 다른 서비스가 중단을 기록하면 전송을 확정하지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  const headers = Promise.withResolvers()
  const first = client(store, () => headers.promise)
  const pending = assert.rejects(first.multiItems(['a']), { kind: 'api' })
  await setImmediate()
  await tick(t, 100)
  let sent = 0
  const second = client(
    store,
    async () => {
      sent++

      return empty()
    },
    {
      async refresh() {
        if (leases.size === 2) {
          headers.resolve(new Response(null, { status: 401 }))
          await pending
        }
      },
      isBlocked: () => false,
      observeMaintenance() {}
    }
  )

  await assert.rejects(second.multiItems(['b']), { kind: 'unavailable' })
  assert.equal(sent, 0)
  assert.equal(leases.size, 0)
})

test('429 파일을 삭제하지 못해도 함께 보낸 요청의 403을 보고하고 파일 정리만 재시도한다', async (t) => {
  const { store, leases } = sharedStore(t)
  const reports = []
  const files = new Set()
  let removable = false
  const budget = createNeopleBudget(
    {
      ...store,
      async report(signal) {
        reports.push(signal.reason)

        return store.report(signal)
      }
    },
    {
      read: () => [],
      save: (signal) => files.add(signal.id),
      remove(signal) {
        if (signal.reason === 'rateLimited' && !removable) {
          throw new Error('synthetic cleanup failure')
        }

        files.delete(signal.id)
      }
    }
  )
  t.after(budget.close)
  const limited = Promise.withResolvers()
  const rejected = Promise.withResolvers()
  const service = createNeopleClientForTest('synthetic', {
    budget,
    fetch: (request) => (request.url.includes('first') ? limited.promise : rejected.promise)
  })

  const first = assert.rejects(service.multiItems(['first']), { kind: 'unavailable' })
  await setImmediate()
  await tick(t, 100)
  const second = assert.rejects(service.multiItems(['second']), { kind: 'api' })
  await setImmediate()
  assert.equal(leases.size, 2)
  limited.resolve(new Response(null, { status: 429 }))
  await first
  rejected.resolve(new Response(null, { status: 403 }))
  await second

  assert.deepEqual(reports, ['rateLimited', 'keyRejected'])
  assert.equal(leases.size, 0)
  assert.equal(files.size, 1)
  removable = true
  await tick(t, 1000)
  assert.equal(files.size, 0)
  assert.deepEqual(reports, ['rateLimited', 'keyRejected'])
  await tick(t, 60_000)
  await assert.rejects(client(store, empty).multiItems(['another']), blocked)
})

test('중단 보고가 실패하면 lease를 반환하지 않고 새 요청 없이 DB 복구를 전파한다', async (t) => {
  const { store, leases } = sharedStore(t)
  let online = false
  const releases = []
  const attempts = []
  const budget = createNeopleBudget({
    ...store,
    async report(signal) {
      attempts.push(signal.id)

      if (!online) {
        throw new Error('synthetic outage')
      }

      return store.report(signal)
    },
    async record(token, event) {
      if (event === 'release') {
        releases.push(token)
      }

      return store.record(token, event)
    }
  })
  t.after(budget.close)
  const service = createNeopleClientForTest('synthetic', {
    budget,
    fetch: async () => new Response(null, { status: 403 })
  })

  await assert.rejects(service.multiItems(['a']), { kind: 'api' })
  assert.equal(leases.size, 1)
  assert.deepEqual(releases, [])
  online = true
  await tick(t, 1000)
  assert.equal(attempts.length, 2)
  assert.equal(attempts[1], attempts[0])
  await assert.rejects(client(store, empty).multiItems(['b']), blocked)
  await tick(t, 30_000)
  await assert.rejects(client(store, empty).multiItems(['c']), blocked)
  assert.equal(leases.size, 0)
  assert.equal(attempts.length, 2)
})

test('본문의 키 거절만 보고되고 헤더의 429가 미전송이면 lease를 반환하지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  const reports = []
  const budget = createNeopleBudget({
    ...store,
    async report(signal) {
      reports.push(signal.reason)

      return signal.reason === 'keyRejected' && store.report(signal)
    }
  })
  const service = createNeopleClientForTest('synthetic', {
    budget,
    fetch: async () => Response.json({ error: { code: 'API003' } }, { status: 429 })
  })

  await assert.rejects(service.multiItems(['a']), { kind: 'internal' })
  assert.deepEqual(reports, ['rateLimited', 'keyRejected'])
  assert.equal(leases.size, 1)
  await budget.close()
  await tick(t, 2000)
  assert.deepEqual(reports, ['rateLimited', 'keyRejected'])
})

test('재시작 시 키 거절부터 보고하고 DB 처리에 실패한 신호만 다시 전송한다', async (t) => {
  const { store } = sharedStore(t)
  const reports = []
  const saves = []
  let online = false
  const budget = createNeopleBudget(
    {
      ...store,
      async report(signal) {
        reports.push(signal.reason)

        if (signal.reason === 'rateLimited' && !online) {
          return false
        }

        return store.report(signal)
      }
    },
    {
      read: () => [
        { id: 'first', reason: 'rateLimited' },
        { id: 'second', reason: 'keyRejected' }
      ],
      save: (signal) => saves.push(signal.id),
      remove() {}
    }
  )
  t.after(budget.close)

  await setImmediate()
  assert.deepEqual(reports, ['keyRejected', 'rateLimited'])
  online = true
  await tick(t, 1000)
  assert.deepEqual(reports, ['keyRejected', 'rateLimited', 'rateLimited'])
  assert.deepEqual(saves, [])
  await tick(t, 60_000)
  await assert.rejects(client(store, empty).multiItems(['a']), blocked)
})

test('키 거절 보고 실패 뒤 release와 close 모두 늦은 전송 시작 기록을 기다린다', async (t) => {
  const { store, leases } = sharedStore(t)
  const dispatch = Promise.withResolvers()
  const events = []
  const budget = createNeopleBudget({
    ...store,
    async record(token, event) {
      if (event === 'dispatched') {
        await dispatch.promise
      }

      events.push(event)

      return store.record(token, event)
    },
    report: async () => false
  })
  const lease = await budget.acquire(t.signal)
  await lease.confirm()
  lease.dispatched()
  lease.observe({ status: 403 })
  const releasing = lease.release().then(() => events.push('released'))
  const closing = budget.close().then(() => events.push('closed'))

  try {
    await setImmediate()
    assert.deepEqual(events, ['confirm'])
  } finally {
    dispatch.resolve()
    await Promise.all([releasing, closing])
  }

  assert.deepEqual(events.slice(0, 2), ['confirm', 'dispatched'])
  assert.equal(leases.size, 1)
})

test('전송 기록을 기다리던 반환이 DB에 반영될 때까지 close가 끝나지 않는다', async (t) => {
  const { store, leases } = sharedStore(t)
  const dispatch = Promise.withResolvers()
  const returning = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const budget = createNeopleBudget({
    ...store,
    async record(token, event) {
      if (event === 'dispatched') {
        await dispatch.promise
      }

      if (event === 'release') {
        returning.resolve()
        await finish.promise
      }

      return store.record(token, event)
    }
  })
  const lease = await budget.acquire(t.signal)
  await lease.confirm()
  lease.dispatched()
  let closed = false
  const closing = budget.close().then(() => {
    closed = true
  })
  await setImmediate()
  const releasing = lease.release()

  try {
    dispatch.resolve()
    await returning.promise
    await setImmediate()
    assert.equal(closed, false)
  } finally {
    finish.resolve()
    await Promise.all([releasing, closing])
  }

  assert.equal(leases.size, 0)
})

for (const event of ['confirm', 'dispatched']) {
  test(`lease 반환을 아직 호출하지 않아도 close는 진행 중인 ${event} 기록을 기다린다`, async (t) => {
    const { store } = sharedStore(t)
    const finish = Promise.withResolvers()
    const events = []
    const budget = createNeopleBudget({
      ...store,
      async record(token, step) {
        if (step === event) {
          await finish.promise
          events.push(step)
        }

        return store.record(token, step)
      }
    })
    const lease = await budget.acquire(t.signal)
    const confirmation = lease.confirm()

    if (event === 'dispatched') {
      await confirmation
      lease.dispatched()
    }

    const closing = budget.close().then(() => events.push('closed'))

    try {
      await setImmediate()
      assert.deepEqual(events, [])
    } finally {
      finish.resolve()
      await closing
    }

    if (event === 'confirm') {
      await assert.rejects(confirmation, { kind: 'unavailable' })
    }

    assert.deepEqual(events, [event, 'closed'])
  })
}
