import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { NeopleRequestFailure } from '@dfragon/neople'
import type { TimelineSyncRequest, TimelineSyncRequestKind } from '@dfragon/database'
import { createNeopleCharacterTimeline } from '@dfragon/server-core/infrastructure/neople/index.js'
import { createTimelineItemDetails } from '../src/infrastructure/neople/index.js'
import { createWorkerNeople } from '../src/runtime/worker-neople.js'
import type { FetchCharacterTimeline } from '@dfragon/server-core/application/character-timeline/ports.js'
import {
  TimelineFailure,
  type TimelineInputs,
  type TimelineSyncFailure
} from '@dfragon/server-core/domain/character-timeline/index.js'
import type { TimelineSyncRequestPorts } from '../src/application/timeline-sync/ports.js'
import type { TimelineSyncRequestRepository } from '../src/application/timeline-sync/repository.js'
import {
  type TimelineSyncRequestRepositories,
  TimelineSyncRequestService
} from '../src/application/timeline-sync/sync-requests.js'
import { testConnection } from './fixtures/worker-budget.js'

const emptyInputs: TimelineInputs = { events: [], items: [] }
const seasons = [
  { id: 9, name: '선계', startsAt: new Date('2023-09-14T06:00:00+09:00') },
  { id: 10, name: '중천', startsAt: new Date('2025-01-09T06:00:00+09:00') },
  { id: 11, name: '천해천', startsAt: new Date('2026-03-26T06:00:00+09:00') }
]

const request = (
  kind: TimelineSyncRequestKind,
  characterId: string,
  seasonId = 0
): TimelineSyncRequest => ({ kind, serverId: 'cain', characterId, seasonId })

const keyOf = ({ kind, serverId, characterId, seasonId }: TimelineSyncRequest) =>
  `${kind}/${serverId}/${characterId}/${seasonId}`

// 요청 테이블의 행 상태만 메모리에 흉내 낸 fake이며 DB를 쓰지 않는다. 집는 순서는 컨테이너 검사가 실제 PostgreSQL에서 확인한다.
function memoryRequests(seed: { request: TimelineSyncRequest; started?: boolean }[]) {
  const rows = new Map(seed.map(({ request, started }) => [keyOf(request), { request, started }]))
  const repository: TimelineSyncRequestRepository = {
    recover: async () => {
      for (const row of rows.values()) {
        row.started = false
      }
    },
    claim: async (kind, limit) => {
      const picked = [...rows.values()].filter((row) => row.request.kind === kind && !row.started)

      return picked.slice(0, limit).map((row) => {
        row.started = true

        return row.request
      })
    },
    remove: async (removed) => {
      rows.delete(keyOf(removed))
    },
    release: async (released) => {
      const row = rows.get(keyOf(released))
      if (row !== undefined) {
        row.started = false
      }
    },
    readSeasons: async () => seasons
  }

  return {
    repository,
    add: (added: TimelineSyncRequest) => {
      rows.set(keyOf(added), { request: added, started: false })
    },
    keys: () => [...rows.keys()],
    started: () => [...rows.values()].filter((row) => row.started).map((row) => keyOf(row.request))
  }
}

// 처음 받는 캐릭터라 종류마다 Neople을 부르는 저장소 fake다. syncedFrom은 정기 동기화가 처음 받은 시각이다.
function freshCharacterStores(syncedFrom: Date | null) {
  const syncFailures: TimelineSyncFailure[] = []

  return {
    syncFailures,
    sync: {
      readSyncState: async () => undefined,
      replaceRange: async () => {},
      recordActive: async () => {},
      recordSuccess: async () => {},
      recordFailure: async (_character, failure) => {
        syncFailures.push(failure)
      }
    },
    seasonBackfill: {
      readSyncedFrom: async () => syncedFrom,
      readState: async () => undefined,
      replaceRange: async () => {},
      recordCompleted: async () => {}
    }
  } satisfies Omit<TimelineSyncRequestRepositories, 'requests'> & {
    syncFailures: TimelineSyncFailure[]
  }
}

// held에 든 길이의 쉼만 테스트가 풀 때까지 붙잡고 나머지는 바로 끝낸다. 테스트가 끝나면 모든 쉼을 붙잡아 끝없는 루프를 세운다.
function pauses(t: TestContext, held: readonly number[]) {
  const waiting: { milliseconds: number; resume: () => void }[] = []
  let finished = false
  t.after(() => {
    finished = true
  })

  return {
    waiting,
    pause: async (milliseconds: number) => {
      if (!finished && !held.includes(milliseconds)) {
        await setImmediate()

        return
      }

      await new Promise<void>((resolve) => {
        waiting.push({ milliseconds, resume: resolve })
      })
    }
  }
}

async function waitUntil(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 1000; attempt++) {
    if (condition()) {
      return
    }

    await setImmediate()
  }

  assert.fail('조건에 닿지 않았다')
}

function startService(
  requests: ReturnType<typeof memoryRequests>,
  ports: Pick<TimelineSyncRequestPorts, 'fetchTimeline' | 'pause'> &
    Partial<Pick<TimelineSyncRequestPorts, 'waitUntilAvailable' | 'createItemDictionary'>>,
  syncedFrom: Date | null = null
) {
  const stores = freshCharacterStores(syncedFrom)
  const reports: Parameters<TimelineSyncRequestPorts['report']>[] = []
  const service = new TimelineSyncRequestService(
    { requests: requests.repository, ...stores },
    {
      fetchTimeline: ports.fetchTimeline,
      waitUntilAvailable: ports.waitUntilAvailable ?? (async () => {}),
      createItemDictionary:
        ports.createItemDictionary ?? (() => ({ lookup: async () => new Map() })),
      report: (code, details) => {
        reports.push([code, details])
      },
      pause: ports.pause
    }
  )
  // run은 끝나지 않는다. lane이 실패해 끝나면 처리되지 않은 rejection으로 테스트를 실패시킨다.
  service.run().catch((error: unknown) => {
    assert.ifError(error)
  })

  return { reports, syncFailures: stores.syncFailures }
}

test('시작하면 끝난 worker가 집어 둔 요청을 다시 처리해 지우고, 빈 테이블은 0.5초 뒤 다시 보아 새 요청을 처리한다', async (t) => {
  const requests = memoryRequests([{ request: request('sync', 'interrupted'), started: true }])
  const fetched: string[] = []
  const { waiting, pause } = pauses(t, [500])

  startService(requests, {
    fetchTimeline: async ({ characterId }) => {
      fetched.push(characterId)

      return emptyInputs
    },
    pause
  })

  await waitUntil(() => requests.keys().length === 0)
  assert(fetched.includes('interrupted'))

  // 두 종류의 lane이 모두 빈 테이블을 보고 0.5초 쉬는 중이라, 쉼을 풀기 전에는 새 요청을 집지 않는다.
  await waitUntil(() => waiting.filter(({ milliseconds }) => milliseconds === 500).length === 2)
  requests.add(request('sync', 'later'))

  for (let turn = 0; turn < 10; turn++) {
    await setImmediate()
  }

  assert(!fetched.includes('later'))

  for (const { resume } of waiting.splice(0)) {
    resume()
  }

  await waitUntil(() => requests.keys().length === 0)
  assert(fetched.includes('later'))
})

test('정기 동기화 16개와 시즌 받기 2개까지만 함께 처리하고, 하나가 끝나면 다음 요청을 집는다', async (t) => {
  const seed = [
    ...Array.from({ length: 20 }, (_, index) => request('sync', `sync-${index}`)),
    ...Array.from({ length: 3 }, (_, index) => request('season-backfill', `season-${index}`, 10))
  ]
  const requests = memoryRequests(seed.map((seeded) => ({ request: seeded })))
  const held = new Map<string, () => void>()
  const heldOf = (prefix: string) => [...held.keys()].filter((id) => id.startsWith(prefix))
  const { pause } = pauses(t, [])
  // 요청마다 첫 구간만 붙잡아, 풀어 주면 나머지 구간을 바로 받고 끝난다.
  const hold: FetchCharacterTimeline = async ({ characterId }) => {
    if (held.has(characterId)) {
      return emptyInputs
    }

    return new Promise((resolve) => {
      held.set(characterId, () => {
        resolve(emptyInputs)
      })
    })
  }
  startService(requests, { fetchTimeline: hold, pause })

  await waitUntil(() => held.size === 18)
  await setImmediate()
  assert.equal(heldOf('sync-').length, 16)
  assert.equal(heldOf('season-').length, 2)
  assert.equal(requests.started().length, 18)

  held.get('season-0')?.()
  await waitUntil(() => heldOf('season-').length === 3)
  assert.equal(heldOf('sync-').length, 16)
  const finished = request('season-backfill', 'season-0', 10)
  assert(!requests.keys().includes(keyOf(finished)))
})

test('집는 요청이 LIMIT보다 많이 와 처리 중인 요청이 상한을 넘으면 0 이하로 집지 않고 기다렸다가, 상한 아래로 내려오면 다시 집는다', async (t) => {
  const seed = Array.from({ length: 4 }, (_, index) =>
    request('season-backfill', `season-${index}`, 10)
  )
  const requests = memoryRequests(seed.map((seeded) => ({ request: seeded })))
  const held = new Map<string, () => void>()
  const { pause } = pauses(t, [])
  let overflowed = false

  // 상한을 넘은 원인은 모르지만 그 상태를 만들려고 첫 번째로 집을 때만 LIMIT보다 한 개 더 돌려준다.
  // PostgreSQL처럼 0 이하의 LIMIT은 거절해, lane이 실패하면 startService가 테스트를 실패시킨다.
  const claim = requests.repository.claim
  requests.repository.claim = async (kind, limit) => {
    assert(limit > 0, `LIMIT ${limit}`)

    if (kind === 'season-backfill' && !overflowed) {
      overflowed = true

      return claim(kind, limit + 1)
    }

    return claim(kind, limit)
  }

  startService(requests, {
    fetchTimeline: async ({ characterId }) => {
      if (held.has(characterId)) {
        return emptyInputs
      }

      return new Promise((resolve) => {
        held.set(characterId, () => {
          resolve(emptyInputs)
        })
      })
    },
    pause
  })

  await waitUntil(() => held.size === 3)
  held.get('season-0')?.()
  held.get('season-1')?.()
  await waitUntil(() => held.size === 4)
})

for (const kind of ['sync', 'season-backfill'] as const) {
  test(`${kind} 요청이 Neople key 사용 중단으로 실패하면 행을 남겨 되돌리고 60초 쉰 뒤 다시 처리한다`, async (t) => {
    const seasonId = kind === 'sync' ? 0 : 10
    const blocked = request(kind, 'blocked', seasonId)
    const requests = memoryRequests([{ request: blocked }])
    let keyAvailable = false
    const { waiting, pause } = pauses(t, [60_000])
    const { reports } = startService(requests, {
      fetchTimeline: async () => {
        if (!keyAvailable) {
          throw new TimelineFailure('unavailable', { keyUnavailable: true })
        }

        return emptyInputs
      },
      pause
    })

    await waitUntil(() => waiting.some(({ milliseconds }) => milliseconds === 60_000))
    assert.deepEqual(requests.keys(), [keyOf(blocked)])
    assert.deepEqual(requests.started(), [])
    assert.deepEqual(reports, [['TIMELINE_SYNC_NEOPLE_UNAVAILABLE', { kind }]])

    keyAvailable = true

    for (const { resume } of waiting.splice(0)) {
      resume()
    }

    await waitUntil(() => requests.keys().length === 0)
  })
}

test('정기 동기화가 key와 무관한 Neople 실패로 끝나면 실패를 동기화 상태에 남기고 행을 지운다', async (t) => {
  const ordinary = request('sync', 'ordinary-failure')
  const requests = memoryRequests([{ request: ordinary }])
  const { waiting, pause } = pauses(t, [60_000])
  const { reports, syncFailures } = startService(requests, {
    fetchTimeline: async () => {
      throw new TimelineFailure('unavailable', { upstream: { status: 503, code: undefined } })
    },
    pause
  })

  await waitUntil(() => requests.keys().length === 0)
  assert.deepEqual(syncFailures, ['neople-unavailable'])
  assert.deepEqual(reports, [])
  assert(!waiting.some(({ milliseconds }) => milliseconds === 60_000))
})

test('시즌 받기는 정기 동기화가 처음 받은 시각 직전 분까지 받고, 시즌 시작부터 받았으면 Neople을 부르지 않고 행을 지운다', async (t) => {
  const { pause } = pauses(t, [])
  const fetched: { start: Date; end: Date }[] = []
  const fetchTimeline: FetchCharacterTimeline = async (_character, range) => {
    fetched.push(range)

    return emptyInputs
  }
  const partial = memoryRequests([{ request: request('season-backfill', 'recent', 10) }])

  startService(partial, { fetchTimeline, pause }, new Date('2025-02-01T06:00:00+09:00'))
  await waitUntil(() => partial.keys().length === 0)

  assert.deepEqual(fetched, [
    {
      start: new Date('2025-01-09T06:00:00+09:00'),
      end: new Date('2025-02-01T05:59:00+09:00')
    }
  ])

  fetched.length = 0
  const covered = memoryRequests([{ request: request('season-backfill', 'covered', 10) }])

  startService(covered, { fetchTimeline, pause }, new Date('2025-01-09T06:00:00+09:00'))
  await waitUntil(() => covered.keys().length === 0)

  assert.deepEqual(fetched, [])
})

test('중천 전 요청이 큐에 남아 있어도 Neople 호출 없이 지운다', async (t) => {
  const requests = memoryRequests([{ request: request('season-backfill', 'retired', 9) }])
  const { pause } = pauses(t, [])
  const sent = t.mock.fn(async () => emptyInputs)
  const { reports } = startService(requests, { fetchTimeline: sent, pause })

  await waitUntil(() => requests.keys().length === 0)

  assert.equal(sent.mock.callCount(), 0)
  assert.deepEqual(reports, [])
})

test('점검 중 재시작하면 요청을 집지 않고, DNF980으로 중단된 요청도 점검 뒤 다시 받는다', async (t) => {
  const start = Date.parse('2026-12-24T04:30:00+09:00')
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start })
  t.mock.method(performance, 'now', () => Date.now())
  const { waiting, pause } = pauses(t, [5000, 60_000])
  const held = request('sync', 'held')
  const requests = memoryRequests([{ request: held, started: true }])
  const recover = t.mock.method(requests.repository, 'recover')
  const claim = t.mock.method(requests.repository, 'claim')
  const release = t.mock.method(requests.repository, 'release')
  const sent = t.mock.method(globalThis, 'fetch', async () => {
    if (Date.now() === start + 5000) {
      return Response.json({ error: { code: 'DNF980' } })
    }

    return Response.json({ timeline: { rows: [] } })
  })

  const report = t.mock.fn(async () => {})
  const { priorityNeople, maintenance } = await createWorkerNeople(
    { apiKey: 'synthetic-key', concurrency: 1, requestsPerSecond: 50 },
    () => {},
    testConnection(),
    {
      read: async () => {
        const startsAt = new Date(start)
        const endsAt = new Date(start + 5000)

        return { windows: [{ startsAt, endsAt }] }
      },
      report
    },
    pause
  )

  const fetchTimeline = createNeopleCharacterTimeline(priorityNeople)
  startService(requests, {
    fetchTimeline,
    waitUntilAvailable: maintenance.waitUntilAvailable,
    pause
  })
  await waitUntil(() => waiting.length === 2)
  assert.deepEqual(requests.started(), [])
  assert.equal(recover.mock.callCount(), 1)
  assert.equal(claim.mock.callCount(), 0)
  assert.equal(sent.mock.callCount(), 0)

  t.mock.timers.tick(5000)

  for (const { resume } of waiting.splice(0)) {
    resume()
  }

  await waitUntil(() => waiting.some(({ milliseconds }) => milliseconds === 60_000))
  assert.equal(report.mock.callCount(), 1)
  assert.equal(sent.mock.callCount(), 1)
  assert.equal(release.mock.callCount(), 1)
  assert.deepEqual(requests.keys(), ['sync/cain/held/0'])
  assert.deepEqual(requests.started(), [])

  t.mock.timers.tick(600_000)

  for (const { resume } of waiting.splice(0)) {
    resume()
  }

  await waitUntil(() => requests.keys().length === 0)
  assert.equal(sent.mock.callCount(), 2)
  const kinds = new Set(claim.mock.calls.map(({ arguments: [kind] }) => kind))
  assert.deepEqual(kinds, new Set(['sync', 'season-backfill']))
})

for (const stage of ['타임라인', '아이템 사전']) {
  test(`${stage} 조회 도중 점검 가드가 막으면 요청을 되돌리고 종료 뒤 처리한다`, async (t) => {
    const start = Date.parse('2026-12-24T04:30:00+09:00')
    t.mock.timers.enable({ apis: ['Date'], now: start - 1 })
    const pending = request('sync', 'blocked')
    const requests = memoryRequests([{ request: pending }])
    const { waiting, pause } = pauses(t, [60_000])
    const sent: string[] = []
    t.mock.method(globalThis, 'fetch', async (input: Request) => {
      const path = new URL(input.url).pathname
      sent.push(path)

      return Response.json(path.endsWith('/timeline') ? { timeline: { rows: [] } } : { rows: [] })
    })

    const { priorityNeople, maintenance } = await createWorkerNeople(
      { apiKey: 'synthetic-key', concurrency: 1, requestsPerSecond: 50 },
      () => {},
      testConnection(),
      {
        read: async () => {
          const startsAt = new Date(start)
          const endsAt = new Date(start + 5000)

          return { windows: [{ startsAt, endsAt }] }
        },
        report: () => assert.fail()
      },
      pause
    )

    const fetch = createNeopleCharacterTimeline(priorityNeople)
    const itemId = 'a'.repeat(32)
    const { syncFailures } = startService(requests, {
      pause,
      waitUntilAvailable: maintenance.waitUntilAvailable,
      fetchTimeline: async (identity, range) => {
        if (Date.now() < start) {
          t.mock.timers.tick(1)
        }

        if (stage === '타임라인') {
          return fetch(identity, range)
        }

        return emptyInputs
      },
      createItemDictionary(onUnavailable) {
        const details = createTimelineItemDetails(priorityNeople, onUnavailable)

        return {
          async lookup() {
            if (stage === '아이템 사전') {
              await details([itemId])
            }

            return new Map()
          }
        }
      }
    })

    await waitUntil(() => waiting.length === 1)
    assert.deepEqual(sent, [])
    assert.deepEqual(requests.keys(), ['sync/cain/blocked/0'])
    assert.deepEqual(requests.started(), [])

    t.mock.timers.tick(60_000)
    waiting[0].resume()
    await waitUntil(() => requests.keys().length === 0)
    const path =
      stage === '타임라인' ? '/df/servers/cain/characters/blocked/timeline' : '/df/multi/items'
    assert.deepEqual(sent, [path])
    assert.deepEqual(syncFailures, [
      stage === '타임라인' ? 'neople-unavailable' : 'item-dictionary'
    ])
  })
}

for (const kind of ['sync', 'season-backfill'] as const) {
  test(`${kind} 아이템 사전의 중단을 요청별로 추적하고 다른 캐릭터의 완료에는 영향을 주지 않는다`, async (t) => {
    const held = request(kind, 'held', 10)
    const completed = request(kind, 'completed', 10)
    const requests = memoryRequests([{ request: held }, { request: completed }])
    const { waiting, pause } = pauses(t, [60_000])
    let blocked = true
    let attempts = 0
    const itemId = 'b'.repeat(32)
    const { syncFailures } = startService(requests, {
      pause,
      fetchTimeline: async ({ characterId }) => {
        if (characterId !== 'held') {
          return emptyInputs
        }

        const item = {
          code: 501,
          occurredAt: new Date(),
          name: '합성',
          itemId,
          itemName: '합성',
          itemRarity: '에픽',
          data: {}
        }

        return { events: [], items: [item] }
      },
      createItemDictionary(onUnavailable) {
        const fetch = createTimelineItemDetails(
          {
            async multiItems() {
              attempts++

              if (blocked) {
                throw new NeopleRequestFailure('unavailable', { keyUnavailable: true })
              }

              return { rows: [] }
            }
          },
          onUnavailable
        )

        return {
          async lookup(ids) {
            if (ids.length > 0) {
              await fetch([...ids])
            }

            return new Map()
          }
        }
      }
    })

    await waitUntil(() => waiting.length === 1)
    assert.deepEqual(requests.keys(), [keyOf(held)])
    assert.deepEqual(requests.started(), [])
    assert.equal(attempts, 1)
    assert.deepEqual(syncFailures, kind === 'sync' ? ['item-dictionary'] : [])
    blocked = false
    waiting[0].resume()
    await waitUntil(() => requests.keys().length === 0)
    assert(attempts > 1)
  })
}

test('여러 요청이 연달아 제한되면 모두 되돌리고 한 번만 쉬며 재시도는 겹치지 않는다', async (t) => {
  const seed = ['first', 'second'].map((id) => ({ request: request('sync', id) }))
  const requests = memoryRequests(seed)
  const { waiting, pause } = pauses(t, [60_000])
  const active = new Set<string>()
  const delayed: (() => void)[] = []
  let overlap = false
  let calls = 0

  startService(requests, {
    pause,
    async fetchTimeline({ characterId }) {
      if (active.has(characterId)) {
        overlap = true
      }
      active.add(characterId)
      calls++
      const attempt = calls

      if (characterId === 'second' && attempt <= 4) {
        await new Promise<void>((resolve) => {
          delayed.push(resolve)
        })
      }

      active.delete(characterId)

      if (attempt <= 4) {
        throw new TimelineFailure('unavailable', { keyUnavailable: true })
      }

      return emptyInputs
    }
  })

  for (const expected of [2, 4]) {
    await waitUntil(() => calls === expected && requests.started().length === 1)
    await setImmediate()
    assert.deepEqual(requests.started(), ['sync/cain/second/0'])
    assert.equal(waiting.length, 0)
    const failSecond = delayed.shift()
    assert(failSecond)
    failSecond()
    await waitUntil(() => waiting.length === 1)
    assert.equal(calls, expected)
    assert.deepEqual(requests.started(), [])
    assert.equal(requests.keys().length, 2)
    waiting.shift()!.resume()
  }
  await waitUntil(() => requests.keys().length === 0)
  assert.equal(calls, 6)
  assert.equal(overlap, false)
})
