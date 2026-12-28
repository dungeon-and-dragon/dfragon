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
const jungcheonStart = at('2025-01-09T06:00:00')
const jungcheonEnd = at('2026-03-26T05:59:00')
const cheonhaecheonStart = at('2026-03-26T06:00:00')
const cheonhaecheonTestEnd = at('2026-12-31T05:59:00')
const retiredStart = at('2023-09-14T06:00:00')
const retiredEnd = at('2025-01-09T05:59:00')
const ranges = new Map<number, TimelineRange>([
  [10, { start: jungcheonStart, end: jungcheonEnd }],
  [11, { start: cheonhaecheonStart, end: cheonhaecheonTestEnd }]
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

  await new SeasonBackfillService(fresh.store, fetchTimeline, noItemDictionary).backfill(job(10))

  assert.deepEqual(fresh.replaced, requested)
  assert.equal(requested.length, 5)
  assert.equal(requested[0]!.start.getTime(), seasonRange(10).start.getTime())
  assert.equal(requested.at(-1)!.end.getTime(), seasonRange(10).end.getTime())
  for (const [index, range] of requested.slice(1).entries()) {
    assert.equal(range.start.getTime(), requested[index]!.end.getTime() + MINUTE_MS)
  }
  assert.ok(fresh.state()?.completedAt)
})

test('받은 위치가 있으면 그다음 분부터 이어 받고, 끝까지 받았으면 Neople을 부르지 않는다', async () => {
  const resumedAt = at('2026-12-01T00:00:00')
  const resumed = memoryStore(state(character, resumedAt))
  const requested: TimelineRange[] = []
  const fetchTimeline: FetchCharacterTimeline = async (_identity, range) => {
    requested.push(range)

    return { events: [], items: [] }
  }

  await new SeasonBackfillService(resumed.store, fetchTimeline, noItemDictionary).backfill(job(11))

  assert.deepEqual(requested, [
    { start: new Date(resumedAt.getTime() + MINUTE_MS), end: seasonRange(11).end }
  ])
  assert.ok(resumed.state()?.completedAt)

  const completed = memoryStore(state(character, seasonRange(11).end, at('2026-11-01T00:00:00')))
  await new SeasonBackfillService(
    completed.store,
    async () => assert.fail('끝까지 받은 캐릭터는 Neople을 부르면 안 된다'),
    noItemDictionary
  ).backfill(job(11))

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
    new SeasonBackfillService(failing.store, fetchTimeline, noItemDictionary).backfill(job(10)),
    TimelineFailure
  )

  assert.equal(calls, 2)
  assert.equal(failing.replaced.length, 1)
  assert.equal(failing.state()?.backfilledUntil.getTime(), at('2025-04-08T05:59:00').getTime())
  assert.equal(failing.state()?.completedAt, null)
})

test('중천 전 시즌은 메타데이터가 있어도 받을 구간을 만들지 않는다', () => {
  const seasons = [
    { id: 11, startsAt: seasonRange(11).start },
    { id: 9, startsAt: retiredStart },
    { id: 10, startsAt: seasonRange(10).start }
  ]
  const now = at('2026-12-01T12:00:00')

  assert.equal(findSeasonBackfillRange(seasons, 9, null, now), undefined)
  assert.deepEqual(findSeasonBackfillRange(seasons, 10, null, now), seasonRange(10))
})

test('중천 전 시즌 받기가 직접 실행돼도 조회하거나 저장하지 않는다', async () => {
  const backfill = new SeasonBackfillService(
    {
      readSyncedFrom: async () => assert.fail('정기 동기화 조회'),
      readState: async () => assert.fail('백필 상태 조회'),
      replaceRange: async () => assert.fail('타임라인 저장'),
      recordCompleted: async () => assert.fail('백필 완료 처리')
    },
    async () => assert.fail('Neople 타임라인 요청'),
    noItemDictionary
  )
  await backfill.backfill({
    character,
    seasonId: 9,
    range: { start: retiredStart, end: retiredEnd }
  })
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
