import {
  type DatabaseClient,
  readNeopleMaintenance,
  recordNeopleMaintenance,
  requestJobRun
} from '@dfragon/database'
import type { MaintenanceStore } from '#application/neople-maintenance.js'

export function createMaintenanceStore(client: DatabaseClient): MaintenanceStore {
  return {
    read: (now) => readNeopleMaintenance(client, now),
    async report(observedAt) {
      // 한쪽이 먼저 실패해도 나머지 DB 작업이 끝나기 전에 연결을 닫지 않는다.
      const results = await Promise.allSettled([
        recordNeopleMaintenance(client, observedAt),
        requestJobRun(client, 'dnf-maintenance-notices', {})
      ])

      const failure = results.find((result) => result.status === 'rejected')

      if (failure) {
        throw failure.reason
      }
    }
  }
}
