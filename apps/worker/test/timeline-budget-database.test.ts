import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import {
  type DatabaseClient,
  type TimelineRange,
  type TimelineSyncRequest,
  createDatabaseClient,
  requestTimelineSync
} from '@dfragon/database'
import type { FetchCharacterTimeline } from '@dfragon/server-core/application/character-timeline/ports.js'
import { TimelineFailure } from '@dfragon/server-core/domain/character-timeline/index.js'
import {
  DatabaseEnhancementBackfillRepository,
  DatabaseSeasonBackfillRepository,
  DatabaseTimelineSyncRepository
} from '@dfragon/server-core/infrastructure/database/index.js'
import { TimelineSyncRequestService } from '../src/application/timeline-sync/index.js'
import { DatabaseTimelineSyncRequestRepository } from '../src/infrastructure/database/index.js'

const port = Number(process.env.DFRAGON_TEST_WORKER_DATABASE_PORT)

// 한 번 처리한 뒤 다음 조회를 멈추고 새 서비스로 재시작한다.
function processOnce(
  db: DatabaseClient,
  target: TimelineSyncRequest,
  fetchTimeline: FetchCharacterTimeline
) {
  const requests = new DatabaseTimelineSyncRequestRepository(db)
  const sync = new DatabaseTimelineSyncRepository(db)
  const seasonBackfill = new DatabaseSeasonBackfillRepository(db)
  const enhancementBackfill = new DatabaseEnhancementBackfillRepository(db)

  return new Promise<string>((resolve, reject) => {
    const service = new TimelineSyncRequestService(
      {
        sync,
        seasonBackfill,
        enhancementBackfill,
        requests: {
          releaseStarted: () => requests.releaseStarted(),
          readSeasons: () => requests.readSeasons(),
          claim: async (kind, limit) => {
            if (kind !== target.kind) {
              return []
            }

            const claimed = await requests.claim(kind, limit)
            assert.deepEqual(claimed, [target])

            return claimed
          },
          async release(request) {
            await requests.release(request)
            resolve('released')
          },
          async remove(request) {
            await requests.remove(request)
            resolve('removed')
          }
        }
      },
      {
        fetchTimeline,
        fetchEnhancementTimeline: fetchTimeline,
        createItemDictionary: () => ({ lookup: async () => new Map() }),
        waitUntilAvailable: async () => {},
        report: (code) => reject(new Error(code)),
        pause: () => new Promise(() => {})
      }
    )

    service.run().catch(reject)
  })
}

for (const kind of ['sync', 'season-backfill'] as const) {
  test(`${kind} 중단과 재시작을 반복해도 저장한 구간과 요청 한 건을 보존하고 마지막에만 완료한다`, {
    skip: !port,
    timeout: 10_000
  }, async (t) => {
    const db = createDatabaseClient({
      host: '127.0.0.1',
      port,
      database: 'worker_test',
      username: 'worker_test',
      password: 'synthetic'
    })
    const serverId = 'cain'
    const characterId = randomUUID()
    const identity = { serverId, characterId }
    const seasonId = kind === 'sync' ? 0 : 10
    const request = { ...identity, kind, seasonId }
    const where = { serverId_characterId: identity }
    t.after(async () => {
      try {
        await db.timelineSyncRequest.deleteMany({ where: identity })
        await db.timelineSeasonBackfill.deleteMany({ where: identity })
        await db.timelineSyncState.deleteMany({ where: identity })
      } finally {
        await db.$disconnect()
      }
    })

    assert.equal(await db.timelineSyncRequest.count(), 0)

    if (kind === 'sync') {
      const syncedUntil = new Date('2025-04-01T00:00:00Z')
      await db.timelineSyncState.create({ data: { ...identity, syncedUntil } })
    }

    await requestTimelineSync(db, [request], { awaited: true })
    const completed: TimelineRange[] = []
    const fetch: FetchCharacterTimeline = async (_character, range) => {
      if (completed.length > 0) {
        throw new TimelineFailure('unavailable', { keyUnavailable: true })
      }

      completed.push(range)

      return { events: [], items: [] }
    }

    async function state() {
      if (kind === 'sync') {
        const row = await db.timelineSyncState.findUniqueOrThrow({ where })

        return { until: row.syncedUntil, success: row.lastSucceededAt }
      }

      const row = await db.timelineSeasonBackfill.findFirstOrThrow({ where: identity })

      return { until: row.backfilledUntil, success: row.completedAt }
    }

    for (let pass = 0; pass < 2; pass++) {
      assert.equal(await processOnce(db, request, fetch), 'released')
      assert.equal(completed.length, 1)
      assert.deepEqual(await state(), { until: completed[0].end, success: null })
      const rows = await db.timelineSyncRequest.findMany({ where: identity })
      assert.equal(rows.length, 1)
      assert.equal(rows[0].startedAt, null)
      assert(rows[0].awaitedAt)
      await requestTimelineSync(db, [request], { awaited: false })
      const startedAt = new Date()
      await db.timelineSyncRequest.updateMany({ where: identity, data: { startedAt } })
    }

    const finish: FetchCharacterTimeline = async (_character, range) => {
      completed.push(range)

      return { events: [], items: [] }
    }
    assert.equal(await processOnce(db, request, finish), 'removed')
    // 정기 동기화는 기록 지연을 반영해 마지막 30분을 다시 받는다.
    const offset = kind === 'sync' ? -30 * 60_000 : 60_000
    assert.equal(completed[1].start.getTime(), completed[0].end.getTime() + offset)
    assert((await state()).success)
    assert.equal(await db.timelineSyncRequest.count({ where: identity }), 0)
  })
}
