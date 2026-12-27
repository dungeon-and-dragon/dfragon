import { setTimeout } from 'node:timers/promises'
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
import { pacePrioritizedNeopleRequests, type WorkerNeople } from '#infrastructure/neople/index.js'

const MAINTENANCE_POLL_MS = 5000

export async function createWorkerNeople(
  configuration: { apiKey: string; concurrency: number; requestsPerSecond: number },
  log: RecordNeopleCall | NeopleRequestLog,
  store: MaintenanceStore,
  pause: (milliseconds: number) => Promise<void> = setTimeout
) {
  const guard = new NeopleMaintenance(store)
  await guard.refresh()

  const maintenance = {
    isBlocked: () => guard.isBlocked(),
    async waitUntilAvailable() {
      for (;;) {
        await guard.refresh()

        if (!guard.isBlocked()) {
          return
        }

        await pause(MAINTENANCE_POLL_MS)
      }
    }
  }

  const requests = pacePrioritizedNeopleRequests((schedule, ensureKeyAvailable, feature) => {
    const { recordCall, observe } =
      typeof log === 'function' ? { recordCall: log } : log.forFeature(feature)
    // 마지막 일정 조회를 기다리는 동안 다른 요청이 키 차단 응답을 받을 수 있다.
    const beforeFetch: RecordNeopleCall = (operation) => {
      ensureKeyAvailable()
      recordCall(operation)
    }

    const logging = observe ? { recordCall: beforeFetch, observe } : beforeFetch

    return createNeopleClient(configuration.apiKey, logging, schedule, guard)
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

  return { ...requests, neople, priorityNeople, maintenance }
}
