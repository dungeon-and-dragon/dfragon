import {
  type DatabaseClient,
  type StatsSetting,
  readStatsSetting,
  updateStatsSetting
} from '@dfragon/database'
import type { StatsSettingRepository } from '#application/stats-settings/repository.js'

export class DatabaseStatsSettingRepository implements StatsSettingRepository {
  constructor(private readonly client: DatabaseClient) {}

  read(): Promise<StatsSetting> {
    return readStatsSetting(this.client)
  }

  update(setting: StatsSetting): Promise<StatsSetting | null> {
    return updateStatsSetting(this.client, setting)
  }
}
