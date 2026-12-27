import {
  type DatabaseClient,
  type Notification,
  type NotificationResult,
  readNotifications,
  claimNotifications,
  finishNotifications,
  type NewsLink,
  readNewsState,
  confirmNewsWindow,
  recordNewsLinks,
  type MaintenanceWindow,
  withdrawMaintenanceWindow,
  saveMaintenanceWindow
} from '@dfragon/database'
import type {
  MaintenanceRepository,
  NewsRepository,
  NotificationRepository
} from '#application/maintenance/repository.js'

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

export class DatabaseNotificationRepository implements NotificationRepository {
  constructor(readonly client: DatabaseClient) {}

  read(now: Date) {
    return readNotifications(this.client, now)
  }

  claim(items: Notification[], now: Date) {
    return claimNotifications(this.client, items, now)
  }

  finish(items: Notification[], result: NotificationResult) {
    return finishNotifications(this.client, items, result)
  }
}
