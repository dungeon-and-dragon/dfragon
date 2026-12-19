import {
  type CharacterActivityInput,
  type ClearPopulationJob,
  type ClearPopulationPage,
  type ClearPopulationSelection,
  type ClearRecordInput,
  type ContentClearCollectionProgress,
  type ContentClearInput,
  type ContentClearPopulationInput,
  type ContentClearSetting,
  type DatabaseClient,
  type StoredClearPopulation,
  type TimelineCharacter,
  countClearPopulation,
  countClearPopulationAdventures,
  finishContentClearCollection,
  readClearPopulationJobs,
  readClearPopulationPage,
  readContentClearCollection,
  readContentClearPopulations,
  readContentClearSettings,
  recordCharactersActive,
  recordClearRecords,
  recordContentClearCollectionProgress,
  recordContentClearPopulation,
  recordContentClears,
  startContentClearCollection
} from '@dfragon/database'
import type { ClearCollectionRepository } from '#application/content-clears/repository.js'

export class DatabaseClearCollectionRepository implements ClearCollectionRepository {
  constructor(private readonly client: DatabaseClient) {}

  readSettings(): Promise<ContentClearSetting[]> {
    return readContentClearSettings(this.client)
  }

  countPopulation(selection: ClearPopulationSelection): Promise<number> {
    return countClearPopulation(this.client, selection)
  }

  readPopulationPage(
    selection: ClearPopulationSelection,
    page: ClearPopulationPage
  ): Promise<TimelineCharacter[]> {
    return readClearPopulationPage(this.client, selection, page)
  }

  readPopulationJobs(minMaxFame: number): Promise<ClearPopulationJob[]> {
    return readClearPopulationJobs(this.client, minMaxFame)
  }

  countPopulationAdventures(minMaxFame: number): Promise<number> {
    return countClearPopulationAdventures(this.client, minMaxFame)
  }

  readPopulations(): Promise<StoredClearPopulation[]> {
    return readContentClearPopulations(this.client)
  }

  readProgress(): Promise<ContentClearCollectionProgress | undefined> {
    return readContentClearCollection(this.client)
  }

  startProgress(startedAt: Date): Promise<void> {
    return startContentClearCollection(this.client, startedAt)
  }

  recordProgress(progress: ContentClearCollectionProgress): Promise<void> {
    return recordContentClearCollectionProgress(this.client, progress)
  }

  recordClears(clears: readonly ContentClearInput[]): Promise<void> {
    return recordContentClears(this.client, clears)
  }

  recordRecords(records: readonly ClearRecordInput[]): Promise<void> {
    return recordClearRecords(this.client, records)
  }

  recordActivities(activities: readonly CharacterActivityInput[]): Promise<void> {
    return recordCharactersActive(this.client, activities)
  }

  recordPopulation(population: ContentClearPopulationInput): Promise<void> {
    return recordContentClearPopulation(this.client, population)
  }

  finishProgress(startedAt: Date): Promise<void> {
    return finishContentClearCollection(this.client, startedAt)
  }
}
