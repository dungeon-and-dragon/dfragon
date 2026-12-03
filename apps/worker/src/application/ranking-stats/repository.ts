import type {
  CharacterSkillStyleInput,
  CharacterStats,
  CharacterStatsSnapshot,
  EquipmentAdoptionDateSnapshots,
  EquipmentAdoptionSample,
  EquipmentAdoptionSections,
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
  readRefetchTargets(options: {
    topCount: number
    limit: number
  }): Promise<SkillStyleSampleCharacter[]>
  recordSkillStyle(style: CharacterSkillStyleInput): Promise<void>
}

export interface SkillChainBackfillRepository {
  readPage(page: {
    after: SkillStyleChainBackfillKey | null
    limit: number
  }): Promise<SkillStyleChainBackfillRow[]>
  fillChain(style: CharacterSkillStyleInput): Promise<boolean>
}

export interface EquipmentAdoptionSnapshotRepository {
  readFamedJobGrows(): Promise<SkillStyleSampleJob[]>
  readSample(
    query: JobSkillAdoptionQuery,
    options: { refetchedFrom?: Date; topCount: number }
  ): Promise<EquipmentAdoptionSample>
  readSections(
    characters: readonly SkillStyleSampleCharacter[],
    options: { observedBefore?: Date }
  ): Promise<EquipmentAdoptionSections[]>
  replaceSnapshots(snapshots: EquipmentAdoptionDateSnapshots): Promise<void>
}
