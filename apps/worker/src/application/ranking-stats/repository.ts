import type {
  CharacterStats,
  CharacterStatsSnapshot,
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  SetAdoptionReplacement,
  SkillAdoptionSampleFilter,
  SkillStyleSampleJob
} from '@dfragon/database'

export interface StatsJobRepository {
  readCharacterStats(): Promise<CharacterStats>
  saveCharacterStats(snapshot: CharacterStatsSnapshot): Promise<void>
  readFamedJobGrows(): Promise<SkillStyleSampleJob[]>
  readJobSkillAdoption(
    job: JobSkillAdoptionQuery,
    filter?: SkillAdoptionSampleFilter
  ): Promise<JobSkillAdoption>
  saveJobSkillAdoption(snapshot: JobSkillAdoptionSnapshot): Promise<void>
  deleteJobSkillAdoptionComputedBefore(before: Date): Promise<number>
  replaceSetAdoption(replacement: SetAdoptionReplacement): Promise<number>
  replaceItemAdoption(replacement: SetAdoptionReplacement): Promise<number>
}
