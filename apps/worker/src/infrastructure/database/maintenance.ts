import {
  type DatabaseClient,
  type NewsLink,
  readNewsState,
  confirmNewsWindow,
  recordNewsLinks,
  type MaintenanceWindow,
  withdrawMaintenanceWindow,
  saveMaintenanceWindow
} from '@dfragon/database'
import type { MaintenanceRepository, NewsRepository } from '#application/maintenance/repository.js'

export class DatabaseMaintenanceRepository implements MaintenanceRepository, NewsRepository {
  constructor(readonly client: DatabaseClient) {}

  withdraw(noticeId: string, checkedAt: Date): Promise<void> {
    return withdrawMaintenanceWindow(this.client, noticeId, checkedAt)
  }

  save(window: MaintenanceWindow): Promise<void> {
    return saveMaintenanceWindow(this.client, window)
  }

  state(now: Date, lastCheckMinutes: number) {
    return readNewsState(this.client, now, lastCheckMinutes)
  }

  confirm(noticeId: string, endsAt: Date, now: Date) {
    return confirmNewsWindow(this.client, noticeId, endsAt, now)
  }

  record(links: NewsLink[], seenAt: Date, noticeId: string | null) {
    return recordNewsLinks(this.client, links, seenAt, noticeId)
  }
}
