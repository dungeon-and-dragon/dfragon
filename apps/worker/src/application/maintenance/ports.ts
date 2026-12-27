import type { MaintenanceWindow, NewsLink } from '@dfragon/database'

export type MaintenanceNotice = Pick<MaintenanceWindow, 'noticeId' | 'noticeUrl' | 'title'>

export interface MaintenanceNotices {
  list(): Promise<MaintenanceNotice[]>
  read(notice: MaintenanceNotice): Promise<MaintenanceWindow>
}

export interface NewsPages {
  read(source: NewsLink['source'], page: number): Promise<{ links: NewsLink[]; lastPage: number }>
}

export type SendNotification = (
  content: string
) => Promise<
  | { status: 'sent'; messageId: string }
  | { status: 'rate_limited'; retryMs: number }
  | { status: 'retry' }
  | { status: 'failed' | 'ambiguous' }
  | { status: 'unauthorized' }
>
