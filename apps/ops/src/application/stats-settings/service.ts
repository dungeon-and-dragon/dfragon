import type { StatsSetting } from '@dfragon/database'
import { OpsFailure } from '#domain/failure.js'
import type { StatsSettingRepository } from './repository.js'

export class StatsSettingService {
  constructor(private readonly repository: StatsSettingRepository) {}

  read(): Promise<StatsSetting> {
    return this.repository.read()
  }

  async update(setting: StatsSetting): Promise<StatsSetting> {
    const saved = await this.repository.update(setting)

    if (saved === null) {
      throw new OpsFailure('statsSettingConflict')
    }

    return saved
  }
}
