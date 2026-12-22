import assert from 'node:assert/strict'
import test from 'node:test'
import type { SeasonBackfillState, TimelineCharacter, TimelineRange } from '@dfragon/database'
import type { HttpAppHandle } from '@dfragon/http-server'
import {
  type AdventureSeasonBackfillRead,
  type AdventureGuildRepository
} from '../src/application/adventure-guild/repository.js'
import {
  type StoredActivitySeason,
  emptySeasonActivity,
  toActivitySeasons,
  toSeasonBackfillSpans,
  withSeasonBackfills
} from '../src/domain/adventure-guild/activity.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { toCharacterSeasonBackfillRange } from '@dfragon/server-core/domain/character-timeline/index.js'
import {
  toSeasonBackfillJobs,
  toSeasonBackfillProgress
} from '../src/domain/character-timeline/season-backfill.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import type { TimelineSyncRequestRepository } from '../src/application/character-timeline/repository.js'
import { memoryTimelineRequests, requestKey } from './timeline-request-fixtures.js'
import {
  ownedAdventureId,
  ownedAdventureOptions,
  ownedAdventurePath,
  ownedFetch
} from './owned-adventure-fixture.js'

// 시즌 시작은 운영 DB seasons 표와 같은 값이고, 캐릭터와 타임라인은 합성이다.
const at = (time: string) => new Date(`${time}+09:00`)
const storedSeasons = [
  { id: 5, name: '마계', startsAt: at('2016-09-01T06:00:00') },
  { id: 6, name: '할렘', startsAt: at('2018-08-09T06:00:00') },
  { id: 7, name: '귀환', startsAt: at('2020-01-09T06:00:00') },
  { id: 8, name: 'THE NEXT JOURNEY', startsAt: at('2022-03-17T06:00:00') },
  { id: 9, name: '선계', startsAt: at('2023-09-14T06:00:00') },
  { id: 10, name: '중천', startsAt: at('2025-01-09T06:00:00') },
  { id: 11, name: '천해천', startsAt: at('2026-03-26T06:00:00') }
]
const now = at('2026-11-07T12:00:00')
const seasons = toActivitySeasons(storedSeasons, now)
const spans = toSeasonBackfillSpans(seasons)
const character = { serverId: 'cain', characterId: 'season-backfill' }
const other = { serverId: 'siroco', characterId: 'season-backfill-other' }
// 중천 시작부터 정기 동기화를 받은 캐릭터다. 이 column 전에 동기화한 캐릭터는 migration이 이 값으로 채운다.
const collectionStart = at('2025-01-09T06:00:00')

function span(seasonId: number) {
  const found = spans.get(seasonId)
  assert.ok(found, `시즌 ${seasonId}`)

  return found
}

function seasonRange(seasonId: number): TimelineRange {
  const { startsAt, nextStartsAt } = span(seasonId)
  const range = toCharacterSeasonBackfillRange(startsAt, nextStartsAt, null, now)
  assert.ok(range, `시즌 ${seasonId}`)

  return range
}

function syncedFrom(requested: TimelineCharacter, from: Date | null) {
  return { ...requested, syncedFrom: from }
}

function state(
  { serverId, characterId }: TimelineCharacter,
  backfilledUntil: Date,
  completedAt: Date | null = null
): SeasonBackfillState {
  return { serverId, characterId, backfilledUntil, completedAt }
}

test('중천과 천해천만 받을 수 있고 비활성 시즌의 시작도 이전 시즌의 종료 경계가 된다', () => {
  const nextStartsAt = at('2026-12-17T06:00:00')
  const afterNextSeason = toActivitySeasons(
    [...storedSeasons, { id: 12, name: '합성 다음 시즌', startsAt: nextStartsAt }],
    nextStartsAt
  )

  assert.deepEqual(
    toSeasonBackfillSpans(afterNextSeason),
    new Map([
      [10, { startsAt: at('2025-01-09T06:00:00'), nextStartsAt: at('2026-03-26T06:00:00') }],
      [11, { startsAt: at('2026-03-26T06:00:00'), nextStartsAt }]
    ])
  )
  assert.deepEqual(seasonRange(10), {
    start: at('2025-01-09T06:00:00'),
    end: at('2026-03-26T05:59:00')
  })
})

test('진행률은 캐릭터들의 구간 수를 더하고, 받은 위치까지 끝난 구간만 받은 것으로 센다', () => {
  // 중천은 캐릭터당 5구간이고 첫 구간은 2025-04-08 05:59에 끝난다.
  const range = seasonRange(10)
  const firstRangeEnd = at('2025-04-08T05:59:00')
  const third = { serverId: 'bakal', characterId: 'season-backfill-third' }
  const characters = [character, other, third].map((each) =>
    syncedFrom(each, at('2026-03-26T06:00:00'))
  )

  assert.deepEqual(toSeasonBackfillProgress(span(10), characters, [], now), {
    done: 0,
    total: 15
  })
  assert.deepEqual(
    toSeasonBackfillProgress(
      span(10),
      characters,
      [state(character, firstRangeEnd), state(other, range.end, at('2026-11-07T00:00:00'))],
      now
    ),
    { done: 6, total: 15 }
  )
  assert.deepEqual(
    toSeasonBackfillProgress(
      span(10),
      characters,
      [state(character, new Date(firstRangeEnd.getTime() - 1))],
      now
    ),
    { done: 0, total: 15 }
  )
})

test('중천 시작부터 정기 동기화를 받은 캐릭터는 중천과 진행 중인 시즌에서 받을 구간이 없다', () => {
  const characters = [syncedFrom(character, collectionStart)]

  assert.deepEqual(toSeasonBackfillProgress(span(10), characters, [], now), { done: 0, total: 0 })
  assert.deepEqual(toSeasonBackfillProgress(span(11), characters, [], now), { done: 0, total: 0 })
  assert.deepEqual(toSeasonBackfillJobs(characters, 11, span(11), [], now), [])
})

test('최근 7일만 처음 받은 캐릭터는 진행 중인 시즌을 처음 받은 시각 직전 분까지 받아야 한다', () => {
  const firstSync = at('2026-10-31T12:00:00')
  const characters = [syncedFrom(character, collectionStart), syncedFrom(other, firstSync)]
  const range = { start: at('2026-03-26T06:00:00'), end: at('2026-10-31T11:59:00') }

  // 천해천 시작부터 2026-10-31까지는 90일 구간 3개다.
  assert.deepEqual(toSeasonBackfillProgress(span(11), characters, [], now), { done: 0, total: 3 })
  assert.deepEqual(toSeasonBackfillJobs(characters, 11, span(11), [], now), [
    { character: other, seasonId: 11, range }
  ])
  assert.deepEqual(
    toSeasonBackfillProgress(
      span(11),
      characters,
      [state(other, range.end, at('2026-11-07T00:00:00'))],
      now
    ),
    { done: 3, total: 3 }
  )
})

test('아직 동기화하지 않은 캐릭터는 지금까지 받고, 끝까지 받았으면 나중에 조회해도 모두 받은 것으로 센다', () => {
  const characters = [syncedFrom(other, null)]
  const completedAt = at('2026-11-07T00:00:00')
  const later = at('2026-12-20T12:00:00')

  assert.deepEqual(toSeasonBackfillJobs(characters, 11, span(11), [], now), [
    {
      character: other,
      seasonId: 11,
      range: { start: at('2026-03-26T06:00:00'), end: at('2026-11-07T11:59:00') }
    }
  ])
  assert.deepEqual(
    toSeasonBackfillProgress(
      span(11),
      characters,
      [state(other, at('2026-11-07T11:59:00'), completedAt)],
      later
    ),
    { done: 4, total: 4 }
  )
})

test('중천 전 시즌은 완료 이력이 있어도 비활성이고 받기 진행률을 노출하지 않는다', () => {
  const full = { done: 9, total: 9 }
  const partial = { done: 3, total: 9 }
  const empty = { done: 0, total: 0 }
  const available = withSeasonBackfills(
    seasons,
    new Map([
      [7, full],
      [8, partial],
      [9, empty],
      [11, partial]
    ])
  ).map(({ id, available, backfill }) => [id, available, backfill])

  assert.deepEqual(available, [
    [5, false, undefined],
    [6, false, undefined],
    [7, false, undefined],
    [8, false, undefined],
    [9, false, undefined],
    [10, true, undefined],
    [11, true, partial]
  ])
})

test('끝까지 받은 캐릭터는 받기 대상에서 빼고, 받는 중이던 캐릭터와 처음 받는 캐릭터는 넣는다', () => {
  const range = { start: at('2025-01-09T06:00:00'), end: at('2026-03-26T05:59:00') }
  const fresh = { serverId: 'bakal', characterId: 'season-backfill-fresh' }
  const characters = [character, other, fresh].map((each) =>
    syncedFrom(each, at('2026-03-26T06:00:00'))
  )
  const jobs = toSeasonBackfillJobs(
    characters,
    10,
    span(10),
    [state(character, range.end, at('2026-11-07T00:00:00')), state(other, range.start)],
    now
  )

  assert.deepEqual(jobs, [
    { character: other, seasonId: 10, range },
    { character: fresh, seasonId: 10, range }
  ])
})

async function listen(
  reader: Pick<AdventureGuildRepository, 'readAdventureSeasonBackfill' | 'readAdventureActivity'>,
  requests: TimelineSyncRequestRepository
): Promise<{ app: HttpAppHandle; origin: string }> {
  const unused = async (): Promise<never> => assert.fail('부르면 안 된다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    ...ownedAdventureOptions(
      {
        readAdventureCharacters: unused,
        hasAdventureTimelineSyncRequests: unused,
        readGuild: unused,
        readAdventureWeeklyClears: unused,
        readAdventureEquipment: unused,
        readAdventureTimeline: unused,
        readAdventureSeasonDays: unused,
        ...reader
      },
      requests
    ),
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl() }
}

const backfillSeasonView: StoredActivitySeason = {
  ...storedSeasons[5]!,
  available: true,
  backfill: { done: 0, total: 10 }
}

function backfillRead(): AdventureSeasonBackfillRead {
  return {
    characters: [character, other],
    season: backfillSeasonView,
    jobs: [character, other].map((requested) => ({
      character: requested,
      seasonId: 10,
      range: seasonRange(10)
    }))
  }
}

test('옛 시즌 받기 요청은 받기를 기다리지 않고 캐릭터마다 요청을 한 번만 넣고, 요청 행이 없어지면 running이 false이다', async (t) => {
  const requests = memoryTimelineRequests()
  const reads: [bigint, number][] = []
  const { app, origin } = await listen(
    {
      readAdventureSeasonBackfill: async (adventureName, seasonId) => {
        reads.push([adventureName, seasonId])

        return backfillRead()
      },
      readAdventureActivity: async () => ({
        characters: [character, other],
        activity: {
          seasons: [backfillSeasonView, { ...storedSeasons[6]!, available: true }],
          season: null,
          ...emptySeasonActivity()
        }
      })
    },
    requests.repository
  )
  t.after(() => app.close())
  const path = `${ownedAdventurePath}/activity/seasons/10/backfill`
  const activityPath = `${ownedAdventurePath}/activity`

  const first = await ownedFetch(new URL(path, origin), { method: 'POST' })
  const second = await ownedFetch(new URL(path, origin), { method: 'POST' })
  const activity = await ownedFetch(new URL(activityPath, origin))

  const expected = {
    id: 10,
    name: '중천',
    startsAt: '2025-01-08T21:00:00.000Z',
    available: true,
    backfill: { done: 0, total: 10, running: true }
  }
  assert.equal(first.status, 200)
  assert.equal(second.status, 200)
  assert.deepEqual(await first.json(), expected)
  assert.deepEqual(await second.json(), expected)
  assert.deepEqual(reads, [
    [ownedAdventureId, 10],
    [ownedAdventureId, 10]
  ])
  assert.deepEqual(requests.inserted.map(requestKey), [
    'season-backfill/cain/season-backfill/10',
    'season-backfill/siroco/season-backfill-other/10'
  ])
  assert.deepEqual((await activity.json()).seasons, [
    expected,
    { id: 11, name: '천해천', startsAt: '2026-03-25T21:00:00.000Z', available: true }
  ])

  for (const requested of [character, other]) {
    requests.remove({ kind: 'season-backfill', ...requested, seasonId: 10 })
  }
  const done = await ownedFetch(new URL(activityPath, origin))

  assert.equal((await done.json()).seasons[0].backfill.running, false)
})

test('받을 캐릭터가 없으면 running이 false이다', async (t) => {
  const { app, origin } = await listen(
    {
      readAdventureSeasonBackfill: async () => ({
        characters: [character],
        season: { ...storedSeasons[6]!, available: true, backfill: { done: 3, total: 3 } },
        jobs: []
      }),
      readAdventureActivity: async () => assert.fail('시즌 활동을 읽으면 안 된다')
    },
    memoryTimelineRequests().repository
  )
  t.after(() => app.close())

  const response = await ownedFetch(
    new URL(`${ownedAdventurePath}/activity/seasons/11/backfill`, origin),
    {
      method: 'POST'
    }
  )

  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).backfill, { done: 3, total: 3, running: false })
})

test('시즌 받기는 잘못된 시즌 번호와 비활성 시즌을 repository와 대기열 호출 전에 거절한다', async (t) => {
  const reads: number[] = []
  const requests = memoryTimelineRequests().repository
  const request = t.mock.fn(requests.request)
  const readSeasonBackfillSeasons = t.mock.fn(requests.readSeasonBackfillSeasons)
  const { app, origin } = await listen(
    {
      readAdventureSeasonBackfill: async (_adventureName, seasonId) => {
        reads.push(seasonId)

        return undefined
      },
      readAdventureActivity: async () => assert.fail('시즌 활동을 읽으면 안 된다')
    },
    { ...requests, request, readSeasonBackfillSeasons }
  )
  t.after(() => app.close())

  for (const season of ['0', '1.5', 'abc', '5', '9', '12', '99', '10']) {
    const response = await ownedFetch(
      new URL(`${ownedAdventurePath}/activity/seasons/${season}/backfill`, origin),
      { method: 'POST' }
    )

    assert.equal(response.status, 400, season)
    assert.equal((await response.json()).error.code, 'INVALID_CHARACTER_QUERY', season)
  }
  assert.deepEqual(reads, [10])
  assert.equal(request.mock.callCount(), 0)
  assert.equal(readSeasonBackfillSeasons.mock.callCount(), 0)
})
