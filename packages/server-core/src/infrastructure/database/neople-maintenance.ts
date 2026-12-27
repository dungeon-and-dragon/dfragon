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
      await Promise.all([
        recordNeopleMaintenance(client, observedAt),
        requestJobRun(client, 'dnf-maintenance-notices', {})
      ])
    }
  }
}
