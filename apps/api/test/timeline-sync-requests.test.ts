import assert from 'node:assert/strict'
import test from 'node:test'
import type { TimelineSyncStateRow } from '@dfragon/database'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { NeopleStageTimings } from '@dfragon/server-core/application/character-detail/index.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { CharacterDetailService } from '../src/application/character-detail/service.js'
import { TimelineSyncRequestService } from '../src/application/character-timeline/sync-requests.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { memoryTimelineRequests } from './timeline-request-fixtures.js'

const character = { serverId: 'siroco', characterId: 'timeline-fixture' }
const now = new Date('2026-11-25T12:00:00Z')
const MINUTE_MS = 60_000
const syncOf = (characterId: string) => ({
  kind: 'sync' as const,
  serverId: 'siroco',
  characterId,
  seasonId: 0
})

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })

  return { promise, release }
}

const clock = { now: () => now }

const state = (
  characterId: string,
  fields: Partial<TimelineSyncStateRow>
): TimelineSyncStateRow => ({
  serverId: 'siroco',
  characterId,
  syncedFrom: null,
  lastSucceededAt: null,
  enhancementBackfilledUntil: null,
  ...fields
})

test('최근 1시간 안에 성공한 캐릭터는 건너뛰고 중천 이전 기록을 일부만 받았거나 처음 보는 캐릭터도 정기 동기화만 요청한다', async () => {
  const recentSuccess = new Date(now.getTime() - 59 * MINUTE_MS)
  const staleSuccess = new Date(now.getTime() - 61 * MINUTE_MS)
  const requests = memoryTimelineRequests([
    state('recent', { lastSucceededAt: recentSuccess }),
    state('stale', { lastSucceededAt: staleSuccess }),
    // 중천 시작(2025-01-09 06:00 KST) 직전 분까지 받은 캐릭터다.
    state('backfilled', { enhancementBackfilledUntil: new Date('2025-01-09T05:59:00+09:00') }),
    state('partial', { enhancementBackfilledUntil: new Date('2024-06-20T05:59:00+09:00') })
  ])
  const service = new TimelineSyncRequestService(requests.repository, clock)
  const characters = ['recent', 'stale', 'backfilled', 'partial', 'unseen'].map((characterId) => ({
    serverId: 'siroco',
    characterId
  }))

  await service.request(characters)

  assert.deepEqual(requests.inserted, [
    syncOf('stale'),
    syncOf('backfilled'),
    syncOf('partial'),
    syncOf('unseen')
  ])
})

test('옛 시즌 받기 요청을 넣으면 그 시즌만 받는 중이고, 행이 없어지면 받는 중이 아니다', async () => {
  const requests = memoryTimelineRequests()
  const service = new TimelineSyncRequestService(requests.repository, clock)
  const start = new Date('2025-01-09T06:00:00+09:00')
  const end = new Date('2026-03-26T05:59:00+09:00')
  const retiredStart = new Date('2023-09-14T06:00:00+09:00')
  const retiredEnd = new Date('2025-01-09T05:59:00+09:00')
  const range = { start, end }
  const retired = {
    character,
    seasonId: 9,
    range: { start: retiredStart, end: retiredEnd }
  }

  await service.requestSeasonBackfill([retired, { character, seasonId: 10, range }])

  assert.deepEqual(requests.inserted, [
    { ...syncOf(character.characterId), kind: 'season-backfill', seasonId: 10 }
  ])
  assert.deepEqual([...(await service.readSeasonBackfillRunning([character]))], [10])
  assert.deepEqual(
    [...(await service.readSeasonBackfillRunning([{ serverId: 'siroco', characterId: 'other' }]))],
    []
  )

  requests.remove({ ...syncOf(character.characterId), kind: 'season-backfill', seasonId: 10 })

  assert.deepEqual([...(await service.readSeasonBackfillRunning([character]))], [])
})

const ignoredTimings: NeopleStageTimings = { record: () => undefined, markShared: () => undefined }
const signal = new AbortController().signal
const common = { ...character, characterName: '합성 캐릭터', jobId: 'job' }
const payloads: CharacterPayloads = {
  basic: { ...common },
  status: { ...common, status: [], buff: [] },
  equipment: { ...common, equipment: [], setItemInfo: [] },
  avatar: { ...common, avatar: [] },
  creature: { ...common, creature: null },
  oath: { ...common, oath: null },
  mist_assimilation: { ...common, mistAssimilation: null },
  skill_style: { ...common, skill: { style: { active: [] } } },
  buff_equipment: { ...common, skill: { buff: null } },
  buff_avatar: { ...common, skill: { buff: null } },
  buff_creature: { ...common, skill: { buff: null } }
}

test('상세 조회는 캐시 적중에도 캐릭터를 받았다고 알리고, 캐릭터를 받지 못하면 알리지 않는다', async (t) => {
  const fetched: CharacterIdentity[] = []
  let found = true
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map()),
    fetchDetails: async () => {
      if (!found) {
        throw new CharacterDetailFailure('api')
      }

      return payloads
    },
    calculateScore: async () => null,
    publishCharacterFetched: ({ serverId, characterId }) => {
      fetched.push({ serverId, characterId })
    }
  })
  t.after(() => service.close())

  await service.get(character, signal, ignoredTimings)
  const cached = await service.get(character, signal, ignoredTimings)
  found = false
  const missing = { serverId: 'siroco', characterId: 'missing' }
  await assert.rejects(service.get(missing, signal, ignoredTimings), CharacterDetailFailure)

  assert.equal(cached.reused, true)
  assert.deepEqual(fetched, [character, character])
})

test('상세 조회는 요청 등록을 기다리지 않고 응답하며 메모리 캐시를 다시 쓸 때도 정기 동기화만 요청한다', {
  timeout: 10_000
}, async (t) => {
  const inserting = gate()
  const insertedTwice = gate()
  let batches = 0
  let fetches = 0
  const requests = memoryTimelineRequests()

  const { app } = await createApiHttpApp({
    search: { searchCharacters: async () => assert.fail('검색을 부르면 안 된다') },
    details: {
      fetchDetails: async () => {
        fetches++

        return payloads
      },
      catalog: new CatalogService(async () => new Map())
    },
    timelineRequests: {
      ...requests.repository,
      request: async (inserted) => {
        await inserting.promise
        await requests.repository.request(inserted)
        batches++

        if (batches === 2) {
          insertedTwice.release()
        }
      }
    },
    todayGrade: { fetchShopGrade: async () => assert.fail('오늘의 등급을 부르면 안 된다') },
    writeAccessLog: () => undefined
  })
  t.after(async () => {
    inserting.release()
    await app.close()
  })
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  const url = new URL(`/characters/siroco/${character.characterId}`, origin)
  const detail = await fetch(url)
  const cached = await fetch(url)

  assert.equal(detail.status, 200)
  assert.equal(cached.status, 200)
  assert.equal(fetches, 1)
  assert.deepEqual(requests.inserted, [])

  inserting.release()
  await insertedTwice.promise

  assert.deepEqual(requests.inserted, [
    syncOf(character.characterId),
    syncOf(character.characterId)
  ])
})
