import assert from 'node:assert/strict'
import test from 'node:test'
import type { SeasonBackfillState, TimelineCharacter, TimelineRange } from '@dfragon/database'
import type { FetchCharacterTimeline } from '../src/application/character-timeline/ports.js'
import type { SeasonBackfillRepository } from '../src/application/character-timeline/repository.js'
import { SeasonBackfillService } from '../src/application/character-timeline/season-backfill.js'
import {
  type SeasonBackfillJob,
  TimelineFailure,
  findSeasonBackfillRange
} from '../src/domain/character-timeline/index.js'

const at = (time: string) => new Date(`${time}+09:00`)
const MINUTE_MS = 60_000
const ranges = new Map<number, TimelineRange>([
  [5, { start: at('2017-09-21T00:00:00'), end: at('2018-08-09T05:59:00') }],
  [7, { start: at('2020-01-09T06:00:00'), end: at('2022-03-17T05:59:00') }],
  [9, { start: at('2023-09-14T06:00:00'), end: at('2025-01-09T05:59:00') }]
])
const character = { serverId: 'cain', characterId: 'season-backfill' }

function seasonRange(seasonId: number): TimelineRange {
  const range = ranges.get(seasonId)
  assert.ok(range, `시즌 ${seasonId}`)

  return range
}

function state(
  { serverId, characterId }: TimelineCharacter,
  backfilledUntil: Date,
  completedAt: Date | null = null
): SeasonBackfillState {
  return { serverId, characterId, backfilledUntil, completedAt }
}

// 저장 함수와 같은 상태 전이를 메모리에 흉내 낸 fake이며 DB를 쓰지 않는다.
function memoryStore(initial?: SeasonBackfillState) {
  let current = initial
  const replaced: TimelineRange[] = []
  const store: SeasonBackfillRepository = {
    readSyncedFrom: async () => null,
    readState: async () => current,
    replaceRange: async (requested, _seasonId, range) => {
      replaced.push(range)
      current = state(requested, range.end, current?.completedAt ?? null)
    },
    recordCompleted: async () => {
      assert.ok(current, '받은 구간이 없으면 끝까지 받음을 기록할 수 없다')
      current = { ...current, completedAt: at('2026-11-07T12:00:00') }
    }
  }

  return { store, replaced, state: () => current }
}

const noItemDictionary = { lookup: async () => new Map() }

function job(seasonId: number): SeasonBackfillJob {
  return { character, seasonId, range: seasonRange(seasonId) }
}

test('처음 받으면 시즌 구간을 앞 구간부터 빈틈없이 모든 코드로 받고 끝까지 받음을 기록한다', async () => {
  const fresh = memoryStore()
  const requested: TimelineRange[] = []
  const fetchTimeline: FetchCharacterTimeline = async (_identity, range) => {
    requested.push(range)

    return { events: [], items: [] }
  }

  await new SeasonBackfillService(fresh.store, fetchTimeline, noItemDictionary).backfill(job(5))

  assert.deepEqual(fresh.replaced, requested)
  assert.equal(requested.length, 4)
  assert.equal(requested[0]!.start.getTime(), at('2017-09-21T00:00:00').getTime())
  assert.equal(requested.at(-1)!.end.getTime(), at('2018-08-09T05:59:00').getTime())
  for (const [index, range] of requested.slice(1).entries()) {
    assert.equal(range.start.getTime(), requested[index]!.end.getTime() + MINUTE_MS)
  }
  assert.ok(fresh.state()?.completedAt)
})

test('받은 위치가 있으면 그다음 분부터 이어 받고, 끝까지 받았으면 Neople을 부르지 않는다', async () => {
  const resumedAt = at('2024-12-01T00:00:00')
  const resumed = memoryStore(state(character, resumedAt))
  const requested: TimelineRange[] = []
  const fetchTimeline: FetchCharacterTimeline = async (_identity, range) => {
    requested.push(range)

    return { events: [], items: [] }
  }

  await new SeasonBackfillService(resumed.store, fetchTimeline, noItemDictionary).backfill(job(9))

  assert.deepEqual(requested, [
    { start: new Date(resumedAt.getTime() + MINUTE_MS), end: at('2025-01-09T05:59:00') }
  ])
  assert.ok(resumed.state()?.completedAt)

  const completed = memoryStore(state(character, seasonRange(9).end, at('2026-11-01T00:00:00')))
  await new SeasonBackfillService(
    completed.store,
    async () => assert.fail('끝까지 받은 캐릭터는 Neople을 부르면 안 된다'),
    noItemDictionary
  ).backfill(job(9))

  assert.deepEqual(completed.replaced, [])
})

test('구간을 받다가 실패하면 저장한 구간까지 남기고 멈추며 끝까지 받음을 기록하지 않는다', async () => {
  const failing = memoryStore()
  let calls = 0
  const fetchTimeline: FetchCharacterTimeline = async () => {
    calls++
    if (calls === 2) {
      throw new TimelineFailure('unavailable')
    }

    return { events: [], items: [] }
  }

  await assert.rejects(
    new SeasonBackfillService(failing.store, fetchTimeline, noItemDictionary).backfill(job(7)),
    TimelineFailure
  )

  assert.equal(calls, 2)
  assert.equal(failing.replaced.length, 1)
  assert.equal(failing.state()?.backfilledUntil.getTime(), at('2020-04-07T05:59:00').getTime())
  assert.equal(failing.state()?.completedAt, null)
})

test('시즌 구간은 그 시즌 시작부터 다음 시즌 시작 직전 분까지이고, Neople이 주지 않는 2017-09-21 전은 뺀다', () => {
  // 순서가 섞여 와도 시작 시각으로 다음 시즌을 찾는다.
  const seasons = [
    { id: 7, startsAt: at('2020-01-09T06:00:00') },
    { id: 5, startsAt: at('2017-06-22T06:00:00') },
    { id: 6, startsAt: at('2018-08-09T06:00:00') }
  ]
  const now = at('2026-12-01T12:00:00')
  const syncedFrom = at('2025-01-09T06:00:00')

  assert.deepEqual(findSeasonBackfillRange(seasons, 5, syncedFrom, now), seasonRange(5))
  assert.deepEqual(findSeasonBackfillRange(seasons, 6, null, now), {
    start: at('2018-08-09T06:00:00'),
    end: at('2020-01-09T05:59:00')
  })
  assert.equal(findSeasonBackfillRange(seasons, 8, syncedFrom, now), undefined)
})

test('진행 중인 시즌은 정기 동기화가 처음 받은 시각 직전 분까지, 아직 동기화하지 않았으면 지금 직전 분까지 받는다', () => {
  const seasons = [
    { id: 10, startsAt: at('2025-01-09T06:00:00') },
    { id: 11, startsAt: at('2026-03-26T06:00:00') }
  ]
  const now = at('2026-12-01T12:00:00')
  const syncedFrom = at('2026-11-24T12:00:00')

  assert.deepEqual(findSeasonBackfillRange(seasons, 11, syncedFrom, now), {
    start: at('2026-03-26T06:00:00'),
    end: at('2026-11-24T11:59:00')
  })
  assert.deepEqual(findSeasonBackfillRange(seasons, 11, null, now), {
    start: at('2026-03-26T06:00:00'),
    end: at('2026-12-01T11:59:00')
  })
  assert.deepEqual(findSeasonBackfillRange(seasons, 10, syncedFrom, now), {
    start: at('2025-01-09T06:00:00'),
    end: at('2026-03-26T05:59:00')
  })
})

test('정기 동기화가 시즌 시작부터 받았거나 아직 시작하지 않은 시즌이면 받을 구간이 없다', () => {
  const seasons = [
    { id: 10, startsAt: at('2025-01-09T06:00:00') },
    { id: 11, startsAt: at('2026-03-26T06:00:00') },
    { id: 12, startsAt: at('2027-01-01T06:00:00') }
  ]
  const now = at('2026-12-01T12:00:00')
  const collectionStart = at('2025-01-09T06:00:00')

  assert.equal(findSeasonBackfillRange(seasons, 10, collectionStart, now), undefined)
  assert.equal(findSeasonBackfillRange(seasons, 11, collectionStart, now), undefined)
  assert.equal(findSeasonBackfillRange(seasons, 12, null, now), undefined)
})
