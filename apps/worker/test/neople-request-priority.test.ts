import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { type NeopleCharacterBasic, createNeopleClientForTest } from '@dfragon/neople'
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
  const client = createNeopleClientForTest(apiKey, {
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
  const held = deferred<void>()
  const sent: string[] = []
  const client = createNeopleClientForTest(apiKey, {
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
  const sent: number[] = []
  const client = createNeopleClientForTest(apiKey, {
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
  const sent: Request[] = []
  const client = createNeopleClientForTest(apiKey, {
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
