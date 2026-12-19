import type {
  CharacterActivityInput,
  ClearPopulationJob,
  ClearPopulationPage,
  ClearPopulationSelection,
  ClearRecordInput,
  ContentClearCollectionProgress,
  ContentClearInput,
  ContentClearPopulationInput,
  ContentClearSetting,
  StoredClearPopulation,
  TimelineCharacter
} from '@dfragon/database'

export interface ClearCollectionRepository {
  readSettings(): Promise<ContentClearSetting[]>
  countPopulation(selection: ClearPopulationSelection): Promise<number>
  readPopulationPage(
    selection: ClearPopulationSelection,
    page: ClearPopulationPage
  ): Promise<TimelineCharacter[]>
  readPopulationJobs(minMaxFame: number): Promise<ClearPopulationJob[]>
  countPopulationAdventures(minMaxFame: number): Promise<number>
  readPopulations(): Promise<StoredClearPopulation[]>
  readProgress(): Promise<ContentClearCollectionProgress | undefined>
  startProgress(startedAt: Date): Promise<void>
  recordProgress(progress: ContentClearCollectionProgress): Promise<void>
  recordClears(clears: readonly ContentClearInput[]): Promise<void>
  recordRecords(records: readonly ClearRecordInput[]): Promise<void>
  recordActivities(activities: readonly CharacterActivityInput[]): Promise<void>
  recordPopulation(population: ContentClearPopulationInput): Promise<void>
  finishProgress(startedAt: Date): Promise<void>
}
