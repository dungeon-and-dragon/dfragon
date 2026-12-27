import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import {
  type NeopleCharacterBasic,
  type ScheduleNeopleRequest,
  createNeopleBudget,
  createNeopleClientForTest,
  startNeopleRequestLog
} from '@dfragon/neople'
import { pacePrioritizedNeopleRequests } from '../src/infrastructure/neople/request-priority.js'

const identity = { serverId: 'cain', characterId: 'synthetic-character' }
const apiKey = 'synthetic-neople-key'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((fulfill) => {
    resolve = fulfill
  })

  return { promise, resolve }
}

function sharedKey() {
  let restingUntil = 0
  let rejected = false
  let sequence = 0

  function available() {
    return !rejected && Date.now() >= restingUntil
  }

  return createNeopleBudget({
    async acquire() {
      if (rejected) {
        return { decision: 'keyRejected' }
      }

      if (!available()) {
        return { decision: 'rateLimited' }
      }

      const token = String(++sequence)

      return { decision: 'granted', token }
    },
    async record(_token, event) {
      return event !== 'confirm' || available()
    },
    async report({ reason }) {
      if (reason === 'keyRejected') {
        rejected = true
      } else {
        restingUntil = Date.now() + 60_000
      }

      return true
    }
  })
}

const basic: NeopleCharacterBasic = {
  serverId: 'cain',
  characterId: 'synthetic-character',
  characterName: '합성',
  adventureName: '모험단',
  level: 115,
  jobId: 'job',
  jobGrowId: 'grow',
  jobName: '귀검사(남)',
  jobGrowName: '眞 웨펀마스터',
  fame: 60_000,
  guildId: null,
  guildName: null
}

test('속도 제한에서 기다리는 수집과 배치 job의 호출보다 나중에 온 동기화 호출이 먼저 나간다', async () => {
  const sent: string[] = []
  const client = (schedule: ScheduleNeopleRequest) =>
    createNeopleClientForTest(apiKey, {
      schedule,
      fetch: async (request) => {
        assert.equal(request.headers.get('apikey'), apiKey)
        sent.push(new URL(request.url).pathname.split('/').slice(5).join('/'))

        return Response.json(request.url.includes('/timeline') ? { timeline: { rows: [] } } : basic)
      }
    })

  const { neople, priorityNeople } = pacePrioritizedNeopleRequests(client, {
    concurrency: 1,
    requestsPerSecond: 100
  })
  const call = (characterId: string) => neople.characterBasic({ ...identity, characterId })

  await Promise.all([
    call('first'),
    call('waiting-a'),
    call('waiting-b'),
    priorityNeople.characterTimeline({ ...identity, characterId: 'late' }, { next: 'synthetic' }),
    call('waiting-c')
  ])

  assert.deepEqual(sent, ['first', 'late/timeline', 'waiting-a', 'waiting-b', 'waiting-c'])
})

test('동기화 요청과 일반 요청은 전체 동시 요청 상한을 공유한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  t.mock.method(performance, 'now', () => Date.now())
  const held = deferred<void>()
  const sent: string[] = []
  const client = (schedule: ScheduleNeopleRequest) =>
    createNeopleClientForTest(apiKey, {
      schedule,
      fetch: async (request) => {
        const characterId = new URL(request.url).pathname.split('/').at(-1)!
        sent.push(characterId)

        if (characterId !== 'queued') {
          await held.promise
        }

        return Response.json(basic)
      }
    })

  const { neople, priorityNeople } = pacePrioritizedNeopleRequests(client, {
    concurrency: 2,
    requestsPerSecond: 100
  })
  const first = neople.characterBasic({ ...identity, characterId: 'first' })
  const second = priorityNeople.characterBasic({ ...identity, characterId: 'second' })
  const queued = neople.characterBasic({ ...identity, characterId: 'queued' })
  await setImmediate()
  t.mock.timers.tick(10)
  await setImmediate()
  t.mock.timers.tick(10)
  await setImmediate()
  assert.deepEqual(sent, ['first', 'second'])

  held.resolve()
  await Promise.all([first, second, queued])
  assert.deepEqual(sent, ['first', 'second', 'queued'])
})

test('동기화 요청과 일반 요청은 초당 요청 수 상한을 공유한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 })
  t.mock.method(performance, 'now', () => Date.now())
  const sent: number[] = []
  const client = (schedule: ScheduleNeopleRequest) =>
    createNeopleClientForTest(apiKey, {
      schedule,
      fetch: async () => {
        sent.push(Date.now())

        return Response.json(basic)
      }
    })

  const { neople, priorityNeople } = pacePrioritizedNeopleRequests(client, {
    concurrency: 2,
    requestsPerSecond: 1
  })
  const first = neople.characterBasic(identity)
  const second = priorityNeople.characterBasic(identity)

  await first
  t.mock.timers.tick(999)
  await setImmediate()
  assert.deepEqual(sent, [0])

  t.mock.timers.tick(1)
  await second
  assert.deepEqual(sent, [0, 1_000])
})

function workerWithFirstResponse(firstResponse: Promise<Response>) {
  const budget = sharedKey()
  const sent: Request[] = []
  const client = (schedule: ScheduleNeopleRequest) =>
    createNeopleClientForTest(apiKey, {
      schedule,
      budget,
      fetch: async (request) => {
        sent.push(request)

        if (sent.length === 1) {
          return firstResponse
        }

        return Response.json(basic)
      }
    })

  const worker = pacePrioritizedNeopleRequests(client, { concurrency: 1, requestsPerSecond: 100 })

  return { ...worker, sent }
}

for (const { status, code } of [{ status: 400, code: 'API002' }, { status: 429 }]) {
  test(`${code ?? status} 응답 후 대기 중이던 요청과 새 요청을 60초 동안 보내지 않는다`, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 0 })
    const firstResponse = deferred<Response>()
    const { neople, priorityNeople, sent, drainFailures } = workerWithFirstResponse(
      firstResponse.promise
    )
    const unavailable = { kind: 'unavailable', keyUnavailable: true }
    const first = assert.rejects(neople.characterBasic(identity), {
      ...unavailable,
      upstream: { status, code }
    })
    const queued = assert.rejects(priorityNeople.characterBasic(identity), {
      ...unavailable,
      upstream: undefined
    })

    firstResponse.resolve(
      code === undefined
        ? new Response(null, { status })
        : Response.json({ error: { code } }, { status })
    )
    await first
    t.mock.timers.tick(10)
    await queued
    t.mock.timers.tick(59_989)
    await assert.rejects(neople.characterBasic(identity), unavailable)
    assert.equal(sent.length, 1)
    assert.equal(drainFailures(), `${status}/${code ?? 'none'}=1`)
    assert.equal(drainFailures(), '')

    t.mock.timers.tick(1)
    assert.deepEqual(await priorityNeople.characterBasic(identity), basic)
    assert.deepEqual(
      sent.map((request) => request.headers.get('apikey')),
      [apiKey, apiKey]
    )
  })
}

for (const { status, code } of [
  { status: 400, code: 'API000' },
  { status: 400, code: 'API003' },
  { status: 400, code: 'API004' },
  { status: 400, code: 'API005' },
  { status: 401 },
  { status: 403 }
]) {
  test(`${code ?? status} 응답 후 시간이 지나도 같은 worker에서 Neople 요청을 보내지 않는다`, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 0 })
    const firstResponse =
      code === undefined
        ? new Response(null, { status })
        : Response.json({ error: { code } }, { status })
    const { neople, priorityNeople, sent, drainFailures } = workerWithFirstResponse(
      Promise.resolve(firstResponse)
    )
    const unavailable = { kind: 'unavailable', keyUnavailable: true }
    await assert.rejects(neople.characterBasic(identity), {
      ...unavailable,
      upstream: { status, code }
    })

    t.mock.timers.tick(600_000)
    await assert.rejects(priorityNeople.characterBasic(identity), unavailable)
    await assert.rejects(neople.characterBasic(identity), unavailable)
    assert.equal(sent.length, 1)
    assert.equal(drainFailures(), `${status}/${code ?? 'none'}=1`)
  })
}

test('worker는 타임라인 대기와 429 응답, 뒤따른 키 차단을 따로 기록한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 0 })
  const lines: unknown[] = []
  const log = startNeopleRequestLog('worker', (line) => lines.push(JSON.parse(line)))
  t.after(log.stop)
  const budget = sharedKey()
  t.mock.method(performance, 'now', () => Date.now())
  const { neople, priorityNeople, drainFailures } = pacePrioritizedNeopleRequests(
    (schedule, feature) =>
      createNeopleClientForTest(apiKey, {
        schedule,
        ...log.forFeature(feature),
        budget,
        fetch: async (request) => {
          if (request.url.includes('/timeline')) {
            return new Response(null, { status: 429 })
          }

          return Response.json(basic)
        }
      }),
    { concurrency: 1, requestsPerSecond: 10 }
  )
  const first = neople.characterBasic(identity)
  const timeline = assert.rejects(
    priorityNeople.characterTimeline(identity, { next: 'synthetic' }),
    {
      keyUnavailable: true
    }
  )
  await first
  t.mock.timers.tick(100)
  await timeline
  const blocked = assert.rejects(neople.multiItems(['synthetic']), { keyUnavailable: true })
  t.mock.timers.tick(100)
  await blocked
  log.stop()

  assert.equal(drainFailures(), '429/none=1')
  assert.deepEqual(lines, [
    { code: 'NEOPLE_API_CALLS', operation: 'characterBasic', count: 1 },
    { code: 'NEOPLE_API_CALLS', operation: 'characterTimeline', count: 1 },
    {
      code: 'NEOPLE_API_REQUESTS',
      service: 'worker',
      second: 0,
      starts: 2,
      peakInFlight: 1,
      inFlight: 0,
      requests: [
        {
          feature: 'collection',
          operation: 'characterBasic',
          starts: 1,
          waitMs: 0,
          maxWaitMs: 0,
          results: { success: 1 },
          rejected: {}
        },
        {
          feature: 'timeline',
          operation: 'characterTimeline',
          starts: 1,
          waitMs: 100,
          maxWaitMs: 100,
          results: { http429: 1 },
          rejected: {}
        },
        {
          feature: 'batch',
          operation: 'multiItems',
          starts: 0,
          waitMs: 100,
          maxWaitMs: 100,
          results: {},
          rejected: { keyUnavailable: 1 }
        }
      ]
    }
  ])
})

test('점검 일정을 기다리는 사이 다른 요청이 키를 차단하면 전송과 실패 집계에서 제외한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 0 })
  const waiting = deferred<void>()
  const response = deferred<Response>()
  const release = deferred<void>()
  const lines: string[] = []
  const log = startNeopleRequestLog('worker', (line) => lines.push(line))
  t.after(log.stop)
  let sent = 0

  const budget = sharedKey()
  t.mock.method(performance, 'now', () => Date.now())
  const { neople, priorityNeople, drainFailures } = pacePrioritizedNeopleRequests(
    (schedule, feature) => {
      const { recordCall, observe } = log.forFeature(feature)
      let queued = false

      return createNeopleClientForTest(apiKey, {
        budget,
        schedule: (request, signal) => {
          queued = true

          return schedule(request, signal)
        },
        maintenance: {
          refresh() {
            if (feature === 'timeline' && queued) {
              waiting.resolve()

              return release.promise
            }
          },
          isBlocked: () => false,
          observeMaintenance() {}
        },
        observe,
        recordCall,
        fetch: async () => {
          sent++

          return response.promise
        }
      })
    },
    { concurrency: 2, requestsPerSecond: 10 }
  )

  const first = assert.rejects(neople.characterBasic(identity), { keyUnavailable: true })
  const second = assert.rejects(priorityNeople.characterTimeline(identity, { next: 'synthetic' }), {
    keyUnavailable: true
  })
  await setImmediate()
  t.mock.timers.tick(100)
  await waiting.promise
  response.resolve(new Response(null, { status: 403 }))
  await first
  release.resolve()
  await second
  log.stop()

  assert.equal(sent, 1)
  assert.equal(drainFailures(), '403/none=1')
  const reports = lines.map((line) => JSON.parse(line))
  assert.deepEqual(reports[0], { code: 'NEOPLE_API_CALLS', operation: 'characterBasic', count: 1 })
  assert.equal(reports[1].starts, 1)
  assert.equal(reports[1].inFlight, 0)
  assert.deepEqual(reports[1].requests[1].rejected, { coordination: 1 })
})
