import type { MaintenanceWindow } from '@dfragon/database'

export interface MaintenanceRepository {
  withdraw(noticeId: string, checkedAt: Date): Promise<void>
  save(window: MaintenanceWindow): Promise<void>
}
