import {
  type DatabaseClient,
  type MaintenanceWindow,
  withdrawMaintenanceWindow,
  saveMaintenanceWindow
} from '@dfragon/database'
import type { MaintenanceRepository } from '#application/maintenance/repository.js'

export class DatabaseMaintenanceRepository implements MaintenanceRepository {
  constructor(readonly client: DatabaseClient) {}

  withdraw(noticeId: string, checkedAt: Date): Promise<void> {
    return withdrawMaintenanceWindow(this.client, noticeId, checkedAt)
  }

  save(window: MaintenanceWindow): Promise<void> {
    return saveMaintenanceWindow(this.client, window)
  }
}
