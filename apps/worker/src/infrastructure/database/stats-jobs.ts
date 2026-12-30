import {
  type DatabaseClient,
  type StatsSetting,
  readStatsSetting,
  type JobSkillAdoption,
  type JobSkillAdoptionQuery,
  type JobSkillAdoptionSnapshot,
  type SetAdoptionReplacement,
  type SkillAdoptionSampleFilter,
  type SkillStyleSampleJob,
  deleteJobSkillAdoptionComputedBefore,
  readFamedJobGrows,
  readJobSkillAdoption,
  replaceItemAdoption,
  replaceSetAdoption,
  saveJobSkillAdoption
} from '@dfragon/database'
import type { StatsJobRepository } from '#application/ranking-stats/repository.js'

export class DatabaseStatsJobRepository implements StatsJobRepository {
  constructor(private readonly client: DatabaseClient) {}

  readStatsSetting(): Promise<StatsSetting> {
    return readStatsSetting(this.client)
  }

  readFamedJobGrows(): Promise<SkillStyleSampleJob[]> {
    return readFamedJobGrows(this.client)
  }

  readJobSkillAdoption(
    job: JobSkillAdoptionQuery,
    filter?: SkillAdoptionSampleFilter
  ): Promise<JobSkillAdoption> {
    return readJobSkillAdoption(this.client, job, filter)
  }

  saveJobSkillAdoption(snapshot: JobSkillAdoptionSnapshot): Promise<void> {
    return saveJobSkillAdoption(this.client, snapshot)
  }

  deleteJobSkillAdoptionComputedBefore(before: Date): Promise<number> {
    return deleteJobSkillAdoptionComputedBefore(this.client, before)
  }

  replaceSetAdoption(replacement: SetAdoptionReplacement): Promise<number> {
    return replaceSetAdoption(this.client, replacement)
  }

  replaceItemAdoption(replacement: SetAdoptionReplacement): Promise<number> {
    return replaceItemAdoption(this.client, replacement)
  }
}
