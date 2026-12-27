import timers from 'node:timers/promises'
import { createNeopleClient, type NeopleRequestLog, NeopleRequestFailure } from '@dfragon/neople'
import {
  type MaintenanceStore,
  NeopleMaintenance
} from '@dfragon/server-core/application/neople-maintenance.js'
import type { createPostgresNeopleBudget } from '@dfragon/server-core/infrastructure/database/index.js'
import { pacePrioritizedNeopleRequests, type WorkerNeople } from '#infrastructure/neople/index.js'

const MAINTENANCE_POLL_MS = 5000

export function createWorkerNeople(
  configuration: { apiKey: string; concurrency: number; requestsPerSecond: number },
  log: NeopleRequestLog,
  connection: ReturnType<typeof createPostgresNeopleBudget>,
  store?: MaintenanceStore
) {
  const shutdown = new AbortController()
  const guard = new NeopleMaintenance(store)
  const requests = pacePrioritizedNeopleRequests(
    (schedule, feature) =>
      createNeopleClient(
        configuration.apiKey,
        log.forFeature(feature),
        schedule,
        guard,
        connection.budget
      ),
    configuration
  )

  async function waitUntilAvailable() {
    for (;;) {
      shutdown.signal.throwIfAborted()
      await guard.refresh()

      if (!guard.isBlocked()) {
        return
      }

      await timers.setTimeout(MAINTENANCE_POLL_MS, undefined, { signal: shutdown.signal })
    }
  }

  // 수집과 정오 작업은 큐 밖에서 점검을 기다린다. 타임라인은 요청 행을 되돌려야 하므로 예외를 전달한다.
  async function runNormal<Result>(request: () => Promise<Result>): Promise<Result> {
    for (;;) {
      try {
        return await request()
      } catch (error) {
        if (
          !(error instanceof NeopleRequestFailure) ||
          (error.blockedBy !== 'maintenance' && error.upstream?.code !== 'DNF980')
        ) {
          throw error
        }

        await waitUntilAvailable()
      }
    }
  }

  const normal = requests.neople
  const neople: WorkerNeople = {
    auction: (query) => runNormal(() => normal.auction(query)),
    characterBasic: (identity) => runNormal(() => normal.characterBasic(identity)),
    characterTimeline: (identity, query) =>
      runNormal(() => normal.characterTimeline(identity, query)),
    multiItems: (ids, signal) => runNormal(() => normal.multiItems(ids, signal)),
    searchItems: (query) => runNormal(() => normal.searchItems(query))
  }

  return {
    ...requests,
    neople,
    waitUntilAvailable,
    async close() {
      shutdown.abort()
      await requests.close()
      await guard.close()
      await connection.close()
    }
  }
}
