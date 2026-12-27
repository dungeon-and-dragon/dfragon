import { setTimeout } from 'node:timers/promises'
import { createNeopleClient, type RecordNeopleCall } from '@dfragon/neople'
import {
  type MaintenanceStore,
  NeopleMaintenance
} from '@dfragon/server-core/application/neople-maintenance.js'
import { pacePrioritizedNeopleRequests } from '#infrastructure/neople/index.js'

const MAINTENANCE_POLL_MS = 5000

export async function createWorkerNeople(
  configuration: { apiKey: string; concurrency: number; requestsPerSecond: number },
  recordNeopleCall: RecordNeopleCall,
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

  const requests = pacePrioritizedNeopleRequests(
    (schedule, ensureKeyAvailable) => {
      // 마지막 일정 조회를 기다리는 동안 다른 요청이 키 차단 응답을 받을 수 있다.
      const beforeFetch: RecordNeopleCall = (operation) => {
        ensureKeyAvailable()
        recordNeopleCall(operation)
      }

      return createNeopleClient(configuration.apiKey, beforeFetch, schedule, guard)
    },
    configuration,
    maintenance
  )

  return { ...requests, maintenance }
}
