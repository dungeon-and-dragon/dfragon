import assert from 'node:assert/strict'
import {
  createDatabaseClient,
  readDatabaseConfiguration,
  recordTimelineSyncSuccess
} from '@dfragon/database'
import { DatabaseTimelineSyncRequestRepository } from './dist/infrastructure/database/character-timeline.js'
import { TimelineSyncRequestService } from './dist/application/character-timeline/sync-requests.js'

// 합성 캐릭터다.
const seasonStart = new Date('2026-01-01T00:00:00+09:00')
const client = createDatabaseClient(readDatabaseConfiguration(process.env))

try {
  const requests = new TimelineSyncRequestService(
    new DatabaseTimelineSyncRequestRepository(client),
    { now: () => new Date() }
  )

  const requestRows = async (characterId) =>
    client.$queryRaw`
      SELECT "kind", "awaited_at" IS NOT NULL AS "awaited", "started_at" IS NULL AS "waiting"
      FROM "timeline_sync_requests" WHERE "character_id" = ${characterId} ORDER BY "kind"`

  const recent = { serverId: 'cain', characterId: 'timeline-request-recent-success' }
  const partial = { serverId: 'cain', characterId: 'timeline-request-partial' }
  const enhancementBackfilledUntil = new Date('2024-12-01T00:00:00+09:00')

  await recordTimelineSyncSuccess(client, recent)
  await client.timelineSyncState.create({ data: { ...partial, enhancementBackfilledUntil } })
  await requests.request([recent, partial])
  assert.deepEqual(await requestRows(recent.characterId), [])
  assert.deepEqual(await requestRows(partial.characterId), [
    { kind: 'sync', awaited: false, waiting: true }
  ])

  assert.deepEqual(
    await client.timelineSyncState.findUniqueOrThrow({
      where: { serverId_characterId: partial },
      select: { enhancementBackfilledUntil: true }
    }),
    { enhancementBackfilledUntil }
  )

  // 옛 시즌 받기 요청 행이 남은 시즌만 그 요청을 넣은 캐릭터들에게 받는 중이다.
  await requests.requestSeasonBackfill([
    { character: recent, seasonId: 10, range: { start: seasonStart, end: seasonStart } }
  ])
  assert.deepEqual([...(await requests.readSeasonBackfillRunning([partial, recent]))], [10])
  assert.deepEqual([...(await requests.readSeasonBackfillRunning([partial]))], [])
  await client.$executeRaw`DELETE FROM "timeline_sync_requests"`
} finally {
  await client.$disconnect()
}
