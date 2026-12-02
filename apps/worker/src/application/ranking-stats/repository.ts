import type {
  CharacterSkillStyleInput,
  CharacterStats,
  CharacterStatsSnapshot,
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  SetAdoptionReplacement,
  SkillAdoptionDateSnapshots,
  SkillAdoptionSampleFilter,
  SkillStyleChainBackfillKey,
  SkillStyleChainBackfillRow,
  SkillStyleSampleCharacter,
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
  replaceSkillAdoptionDateSnapshots(snapshots: SkillAdoptionDateSnapshots): Promise<void>
  deleteJobSkillAdoptionComputedBefore(before: Date): Promise<number>
  replaceSetAdoption(replacement: SetAdoptionReplacement): Promise<number>
  replaceItemAdoption(replacement: SetAdoptionReplacement): Promise<number>
}

export interface SkillStyleCollectionRepository {
  readTargets(options: { refetchBefore?: Date }): Promise<SkillStyleSampleCharacter[]>
  recordSkillStyle(style: CharacterSkillStyleInput): Promise<void>
}

export interface SkillChainBackfillRepository {
  readPage(page: {
    after: SkillStyleChainBackfillKey | null
    limit: number
  }): Promise<SkillStyleChainBackfillRow[]>
  fillChain(style: CharacterSkillStyleInput): Promise<boolean>
}
