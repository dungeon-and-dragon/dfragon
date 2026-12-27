import type { MaintenanceWindow } from '@dfragon/database'

export type MaintenanceNotice = Pick<MaintenanceWindow, 'noticeId' | 'noticeUrl' | 'title'>

export interface MaintenanceNotices {
  list(): Promise<MaintenanceNotice[]>
  read(notice: MaintenanceNotice): Promise<MaintenanceWindow>
}
