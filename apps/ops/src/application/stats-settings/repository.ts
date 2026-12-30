import type { StatsSetting } from '@dfragon/database'

export interface StatsSettingRepository {
  read(): Promise<StatsSetting>
  update(setting: StatsSetting): Promise<StatsSetting | null>
}
