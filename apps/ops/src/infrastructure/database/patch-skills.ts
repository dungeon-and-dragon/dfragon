import {
  type DatabaseClient,
  type JobSkillAdoption,
  type PatchSkillGrow,
  type PatchSkillVisibilityChange,
  type SkillAdoptionDateQuery,
  type SkillLevelCap,
  type SkillLevelCapChange,
  readPatchSkillVisibility,
  readSkillAdoptionDateSnapshot,
  readSkillLevelCaps,
  resetPatchSkillVisibility,
  resetSkillLevelCap,
  setPatchSkillVisibility,
  setSkillLevelCap
} from '@dfragon/database'
import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import type { PatchSkillKey, PatchSkillRepository } from '#application/patch-skills/repository.js'

export class DatabasePatchSkillRepository implements PatchSkillRepository {
  constructor(private readonly client: DatabaseClient) {}

  async readAdoption(query: SkillAdoptionDateQuery): Promise<JobSkillAdoption | null> {
    const snapshot = await readSkillAdoptionDateSnapshot(this.client, query)

    if (snapshot === null) {
      return null
    }

    return snapshot.adoption
  }

  readVisibility(grow: PatchSkillGrow): Promise<PatchSkillVisibility> {
    return readPatchSkillVisibility(this.client, grow)
  }

  setVisibility(change: PatchSkillVisibilityChange): Promise<void> {
    return setPatchSkillVisibility(this.client, change)
  }

  resetVisibility(skill: PatchSkillKey): Promise<void> {
    return resetPatchSkillVisibility(this.client, skill)
  }

  readLevelCaps(grow: PatchSkillGrow): Promise<SkillLevelCap[]> {
    return readSkillLevelCaps(this.client, grow)
  }

  setLevelCap(change: SkillLevelCapChange): Promise<void> {
    return setSkillLevelCap(this.client, change)
  }

  resetLevelCap(skill: PatchSkillKey): Promise<void> {
    return resetSkillLevelCap(this.client, skill)
  }
}
