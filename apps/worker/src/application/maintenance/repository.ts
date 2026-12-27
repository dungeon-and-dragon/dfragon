import type {
  MaintenanceWindow,
  Notification,
  NotificationResult,
  NewsLink,
  NewsWindow
} from '@dfragon/database'

export interface MaintenanceRepository {
  withdraw(noticeId: string, checkedAt: Date): Promise<void>
  save(window: MaintenanceWindow): Promise<void>
}

export interface NewsRepository extends Pick<MaintenanceRepository, 'save'> {
  state(
    now: Date,
    lastCheckMinutes: number
  ): Promise<{
    noticeStartedAt: Date | null
    lastSeenAt: Date | null
    nextStart: Date | null
    windows: NewsWindow[]
  }>
  confirm(noticeId: string, endsAt: Date, now: Date): Promise<void>
  record(links: NewsLink[], seenAt: Date, noticeId: string | null): Promise<string[]>
}

export interface NotificationRepository {
  read(now: Date): Promise<{
    pending: number
    ambiguous: number
    failed: number
    limited: boolean
    ready: Notification[]
  }>
  claim(items: Notification[], now: Date): Promise<void>
  finish(items: Notification[], result: NotificationResult): Promise<void>
}
