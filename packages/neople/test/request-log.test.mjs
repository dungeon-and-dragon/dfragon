import assert from 'node:assert/strict'
import test from 'node:test'
import { createNeopleClientForTest, startNeopleRequestLog } from '@dfragon/neople'

const query = { characterName: '합성검색어', limit: 10, wordType: 'full' }

function capture(t, now = 0) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now })
  const lines = []
  const log = startNeopleRequestLog('api', (line) => lines.push(JSON.parse(line)))
  t.after(log.stop)

  return { lines, log }
}

test('초 경계를 넘겨 본문을 기다리면 다음 초의 시작 수에 더하지 않고 동시 실행에만 포함한다', async (t) => {
  const { lines, log } = capture(t, 999)
  const reading = Promise.withResolvers()
  const release = Promise.withResolvers()
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('characterSearch'),
    fetch: async () =>
      new Response(
        new ReadableStream(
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
      )
  })
  const first = client.searchCharacters('cain', query)
  await reading.promise
  t.mock.timers.tick(1)
  const shop = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('todayGrade'),
    fetch: async () => Response.json({ itemGradeValue: 25 })
  })
  await shop.itemShop('synthetic-item', t.signal)
  t.mock.timers.tick(1000)
  release.resolve()
  await first
  log.stop()
  const seconds = lines.filter(({ code }) => code === 'NEOPLE_API_REQUESTS')
  assert.deepEqual(
    seconds.map(({ service, second, starts, peakInFlight, inFlight }) => [
      service,
      second,
      starts,
      peakInFlight,
      inFlight
    ]),
    [
      ['api', 0, 1, 1, 1],
      ['api', 1, 1, 2, 1],
      ['api', 2, 0, 1, 0]
    ]
  )
  assert.deepEqual(seconds[0].requests[0].results, {})
  assert.deepEqual(seconds[1].requests[0].results, { success: 1 })
  assert.deepEqual(seconds[2].requests[0].results, { empty: 1 })
})

test('전송 직전 점검에 막힌 요청은 대기만 기록하고 fetch 시각도 알리지 않는다', async (t) => {
  const { lines, log } = capture(t)
  let blocked = false
  let sent = 0
  let notified = 0
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('characterSearch'),
    maintenance: {
      refresh() {},
      isBlocked: () => blocked,
      observeMaintenance() {}
    },
    schedule: (request) => {
      t.mock.timers.tick(85)
      blocked = true

      return request(() => notified++)
    },
    fetch: async () => {
      sent++

      return Response.json({ rows: [] })
    }
  })
  await assert.rejects(client.searchCharacters('cain', query), { kind: 'unavailable' })
  log.stop()
  assert.equal(sent, 0)
  assert.equal(notified, 0)
  assert.deepEqual(lines, [
    {
      code: 'NEOPLE_API_REQUESTS',
      service: 'api',
      second: 0,
      starts: 0,
      peakInFlight: 0,
      inFlight: 0,
      requests: [
        {
          feature: 'characterSearch',
          operation: 'searchCharacters',
          starts: 0,
          waitMs: 85,
          maxWaitMs: 85,
          results: {},
          rejected: { maintenance: 1 }
        }
      ]
    }
  ])
})

test('공급자 제한과 키 거절, 장애, 빈 결과를 고정된 값으로만 남긴다', async (t) => {
  const { lines, log } = capture(t)
  const responses = [
    new Response(null, { status: 429 }),
    Response.json({ error: { code: 'API002' } }, { status: 503 }),
    Response.json({ error: { code: 'API004' } }, { status: 400 }),
    new Response(null, { status: 403 }),
    new Response('synthetic-body', { status: 503 }),
    Response.json({ error: { code: 'XYZ123', message: 'synthetic-message' } }),
    Response.json({ rows: [] })
  ]
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('characterSearch'),
    fetch: async () => responses.shift()
  })

  for (let index = 0; index < 6; index++) {
    await assert.rejects(client.searchCharacters('synthetic-id', query))
  }

  await client.searchCharacters('synthetic-id', query)
  log.stop()
  assert.deepEqual(lines, [
    { code: 'NEOPLE_API_CALLS', operation: 'searchCharacters', count: 7 },
    {
      code: 'NEOPLE_API_REQUESTS',
      service: 'api',
      second: 0,
      starts: 7,
      peakInFlight: 1,
      inFlight: 0,
      requests: [
        {
          feature: 'characterSearch',
          operation: 'searchCharacters',
          starts: 7,
          waitMs: 0,
          maxWaitMs: 0,
          rejected: {},
          results: { http429: 1, API002: 1, keyRejected: 2, http503: 1, upstreamError: 1, empty: 1 }
        }
      ]
    }
  ])
})

test('전송 뒤 취소와 timeout은 각각 한 번으로 세고 동시 실행 수를 복원한다', async (t) => {
  const { lines, log } = capture(t)
  const controller = new AbortController()
  const started = Promise.withResolvers()
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('todayGrade'),
    fetch: async (request) => {
      if (!controller.signal.aborted) {
        controller.abort()
        request.signal.throwIfAborted()
      }

      return new Promise((_, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason), {
          once: true
        })
        started.resolve()
      })
    }
  })
  await assert.rejects(client.itemShop('item', controller.signal), { kind: 'api' })
  const pending = assert.rejects(client.itemShop('item', t.signal), { kind: 'timeout' })
  await started.promise
  t.mock.timers.tick(10_000)
  await pending
  log.stop()
  const seconds = lines.filter(({ code }) => code === 'NEOPLE_API_REQUESTS')
  assert.equal(seconds[0].starts, 2)
  assert.equal(seconds[0].peakInFlight, 1)
  assert.deepEqual(seconds[0].requests[0].results, { cancelled: 1 })
  assert.equal(seconds.at(-1).inFlight, 0)
  assert.deepEqual(seconds.at(-1).requests[0].results, { timeout: 1 })
  assert.deepEqual(
    lines.filter(({ code }) => code === 'NEOPLE_API_CALLS'),
    [{ code: 'NEOPLE_API_CALLS', operation: 'itemShop', count: 2 }]
  )
})

test('로그의 서비스, 기능, 요청 종류에 임의의 문자열을 남기지 않는다', (t) => {
  const { lines, log } = capture(t)
  assert.throws(() => startNeopleRequestLog('synthetic-service', () => {}), TypeError)
  assert.throws(() => log.forFeature('synthetic-name'), TypeError)
  const { recordCall, observe } = log.forFeature('todayGrade')
  recordCall('synthetic-id')
  assert.throws(() => observe('synthetic-id'), TypeError)
  log.stop()
  assert.deepEqual(lines, [])
})

test('본문 수신 실패와 로그 출력 실패 뒤에도 다음 전송의 동시 실행 수가 복원된다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 0 })
  const lines = []
  const log = startNeopleRequestLog('api', (line) => {
    const data = JSON.parse(line)

    if (data.second === 0) {
      throw new Error('synthetic output failure')
    }

    lines.push(data)
  })
  t.after(log.stop)
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('characterSearch'),
    fetch: async () => {
      if (Date.now() === 0) {
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.error(new Error('synthetic body failure'))
            }
          })
        )
      }

      return Response.json({ rows: [] })
    }
  })
  await assert.rejects(client.searchCharacters('cain', query), { kind: 'api' })
  t.mock.timers.tick(1000)
  await client.searchCharacters('cain', query)
  log.stop()

  assert.deepEqual(lines[0], { code: 'NEOPLE_API_CALLS', operation: 'searchCharacters', count: 2 })
  assert.equal(lines[1].second, 1)
  assert.equal(lines[1].peakInFlight, 1)
  assert.equal(lines[1].inFlight, 0)
})

test('집계 타이머가 늦어져도 본문을 기다린 모든 초에 동시 실행 수가 남는다', async (t) => {
  const { lines, log } = capture(t, 999)
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('characterSearch'),
    fetch: async () => {
      const body = new ReadableStream(
        {
          pull(controller) {
            // timer를 실행하지 않고 본문을 읽는 동안 두 초를 건너뛴다.
            t.mock.timers.setTime(3001)
            controller.enqueue(new TextEncoder().encode('{"rows":[]}'))
            controller.close()
          }
        },
        { highWaterMark: 0 }
      )

      return new Response(body)
    }
  })

  await client.searchCharacters('cain', query)
  t.mock.timers.setTime(6000)
  log.stop()

  const seconds = lines.filter(({ code }) => code === 'NEOPLE_API_REQUESTS')
  assert.deepEqual(
    seconds.map(({ second, starts, peakInFlight, inFlight }) => [
      second,
      starts,
      peakInFlight,
      inFlight
    ]),
    [
      [0, 1, 1, 1],
      [1, 0, 1, 1],
      [2, 0, 1, 1],
      [3, 0, 1, 0]
    ]
  )
  assert.deepEqual(seconds[1].requests, [])
  assert.deepEqual(seconds[2].requests, [])
  assert.deepEqual(seconds[3].requests[0].results, { empty: 1 })
})

for (const [status, result] of [
  [429, 'http429'],
  [401, 'keyRejected'],
  [403, 'keyRejected'],
  [503, 'http503'],
  [500, 'upstreamError'],
  [200, 'requestError']
]) {
  test(`HTTP ${status} 헤더를 받은 뒤 본문 수신에 실패하면 ${result}로 한 번 집계한다`, async (t) => {
    const { lines, log } = capture(t)
    const client = createNeopleClientForTest('synthetic-key', {
      ...log.forFeature('characterSearch'),
      fetch: async () => {
        const body = new ReadableStream(
          {
            pull(controller) {
              controller.error(new TypeError('synthetic stream error'))
            }
          },
          { highWaterMark: 0 }
        )

        return new Response(body, { status })
      }
    })

    await assert.rejects(client.searchCharacters('cain', query), {
      kind: 'api',
      upstream: undefined
    })
    log.stop()

    const seconds = lines.filter(({ code }) => code === 'NEOPLE_API_REQUESTS')
    assert.equal(seconds.length, 1)
    assert.equal(seconds[0].starts, 1)
    assert.equal(seconds[0].inFlight, 0)
    assert.deepEqual(seconds[0].requests[0].results, { [result]: 1 })
  })
}

test('전송 중 시계가 하루 뛰어도 중간 초를 채우는 로그는 lease 수명까지만 남긴다', async (t) => {
  const { lines, log } = capture(t)
  const client = createNeopleClientForTest('synthetic-key', {
    ...log.forFeature('characterSearch'),
    fetch: async () => {
      t.mock.timers.setTime(86_400_000)

      return Response.json({ rows: [] })
    }
  })

  await client.searchCharacters('cain', query)
  log.stop()
  const seconds = lines.filter(({ code }) => code === 'NEOPLE_API_REQUESTS')
  assert.equal(seconds.length, 32)
  assert.equal(seconds[0].starts, 1)
  assert.equal(seconds.at(-1).second, 86_400)
  assert.equal(seconds.at(-1).inFlight, 0)
})
