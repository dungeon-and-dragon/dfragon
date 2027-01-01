import timers from 'node:timers/promises'
import {
  NeopleRequestFailure,
  createNeopleClient,
  type RecordNeopleCall,
  type NeopleRequestLog
} from '@dfragon/neople'
import {
  type MaintenanceStore,
  NeopleMaintenance
} from '@dfragon/server-core/application/neople-maintenance.js'
import type { createPostgresNeopleBudget } from '@dfragon/server-core/infrastructure/database/index.js'
import { pacePrioritizedNeopleRequests, type WorkerNeople } from '#infrastructure/neople/index.js'

const MAINTENANCE_POLL_MS = 5000

export async function createWorkerNeople(
  configuration: { apiKey: string; concurrency: number; requestsPerSecond: number },
  log: RecordNeopleCall | NeopleRequestLog,
  connection: ReturnType<typeof createPostgresNeopleBudget>,
  store: MaintenanceStore,
  pause?: (milliseconds: number) => Promise<void>
) {
  const shutdown = new AbortController()
  const guard = new NeopleMaintenance(store)
  await guard.refresh()

  const maintenance = {
    isBlocked: () => guard.isBlocked(),
    async waitUntilAvailable() {
      for (;;) {
        shutdown.signal.throwIfAborted()
        await guard.refresh()

        if (!guard.isBlocked()) {
          return
        }

        if (pause) {
          await pause(MAINTENANCE_POLL_MS)
        } else {
          await timers.setTimeout(MAINTENANCE_POLL_MS, undefined, { signal: shutdown.signal })
        }
      }
    }
  }

  const requests = pacePrioritizedNeopleRequests((schedule, feature) => {
    const logging = typeof log === 'function' ? log : log.forFeature(feature)

    return createNeopleClient(configuration.apiKey, logging, schedule, guard, connection.budget)
  }, configuration)

  async function run<Result>(request: () => Promise<Result>, priority: boolean): Promise<Result> {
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

        if (priority) {
          throw new NeopleRequestFailure('unavailable', {
            keyUnavailable: true,
            upstream: error.upstream,
            blockedBy: error.blockedBy
          })
        }

        await maintenance.waitUntilAvailable()
      }
    }
  }

  function wrap(priority: boolean): WorkerNeople {
    const client = priority ? requests.priorityNeople : requests.neople

    return {
      characterBasic: (identity) => run(() => client.characterBasic(identity), priority),
      characterTimeline: (identity, query) =>
        run(() => client.characterTimeline(identity, query), priority),
      multiItems: (ids, signal) => run(() => client.multiItems(ids, signal), priority)
    }
  }

  const neople = wrap(false)
  const priorityNeople = wrap(true)

  return {
    ...requests,
    marketClient: requests.neople,
    neople,
    priorityNeople,
    maintenance,
    async close() {
      shutdown.abort()
      await requests.close()
      await guard.close()
      await connection.close()
    }
  }
}
