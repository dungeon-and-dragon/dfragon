import {
  type ClearAdventureSize,
  type ClearContentScoreSample,
  type ClearContentWeek,
  type ClearContentWeekSamples,
  type StoredClearContentWeekSample,
  type ClearFameBandCount,
  type ClearFameSample,
  type ClearFirstWeekCount,
  type ClearJobFameSample,
  type ClearJobScoreSample,
  type ClearOverviewWeekSamples,
  type ClearPopulationJob,
  type ClearScoreBandCount,
  type ClearWeekMoveCount,
  type ClearWeekMoveSelection,
  type ClearStreakCount,
  type ClearTimeCount,
  type ClearWeekComparison,
  type ClearWeekGroupSample,
  type ClearWeekGroupScoreSample,
  type ClearWeekRatioCount,
  type ClearWeekSelection,
  type ContentClearPopulationInput,
  type ContentClearSetting,
  type DatabaseClient,
  type LegionClearWeek,
  type StoredClearPopulation,
  analyzeContentClears,
  countClearPopulationAdventures,
  readClearPopulationJobs,
  readContentClearAdventureSizes,
  readContentClearCollectedAt,
  readContentClearSettings,
  readContentClearFameBands,
  readContentClearFames,
  readContentClearFirstWeeks,
  readContentClearJobFames,
  readContentClearJobScores,
  readContentClearOverviewSampleWeeks,
  readContentClearOverviewSamples,
  readContentClearPopulations,
  readContentClearRaidTimes,
  readContentClearScoreBands,
  readContentClearScores,
  readContentClearWeekMoves,
  readContentClearStreaks,
  readContentClearWeekGroupScores,
  readContentClearWeekGroups,
  readContentClearWeekRatioCounts,
  readContentClearWeekSampleWeeks,
  readContentClearWeekSamples,
  readSelectedContentClearJobFames,
  readSelectedContentClearJobScores,
  readSelectedContentClearTimes,
  recordContentClearOverviewSamples,
  recordContentClearPopulation,
  recordContentClearWeekSamples,
  recordLegionContentClears
} from '@dfragon/database'
import type {
  ClearStatsRepository,
  ClearWeekSampleRepository
} from '#application/content-clears/repository.js'

export class DatabaseClearStatsRepository
  implements ClearStatsRepository, ClearWeekSampleRepository
{
  constructor(private readonly client: DatabaseClient) {}

  readCollectedAt(): Promise<Date | null> {
    return readContentClearCollectedAt(this.client)
  }

  readSettings(): Promise<ContentClearSetting[]> {
    return readContentClearSettings(this.client)
  }

  readPopulations(): Promise<StoredClearPopulation[]> {
    return readContentClearPopulations(this.client)
  }

  readWeekRatioCounts(): Promise<ClearWeekRatioCount[]> {
    return readContentClearWeekRatioCounts(this.client)
  }

  readAdventureSizes(selection: ClearWeekSelection): Promise<ClearAdventureSize[]> {
    return readContentClearAdventureSizes(this.client, selection)
  }

  readContentJobFames(
    selection: ClearWeekSelection,
    minFame: number | undefined
  ): Promise<ClearJobFameSample[]> {
    return readSelectedContentClearJobFames(this.client, selection, minFame)
  }

  readContentTimes(selection: ClearWeekSelection): Promise<ClearTimeCount[]> {
    return readSelectedContentClearTimes(this.client, selection)
  }

  readFirstWeeks(contentId: string): Promise<ClearFirstWeekCount[]> {
    return readContentClearFirstWeeks(this.client, contentId)
  }

  readFameBands(selection: ClearWeekSelection, minFame: number): Promise<ClearFameBandCount[]> {
    return readContentClearFameBands(this.client, selection, minFame)
  }

  readWeekGroups(comparison: ClearWeekComparison): Promise<ClearWeekGroupSample[]> {
    return readContentClearWeekGroups(this.client, comparison)
  }

  readWeekMoves(selection: ClearWeekMoveSelection): Promise<ClearWeekMoveCount[]> {
    return readContentClearWeekMoves(this.client, selection)
  }

  readStreaks(selection: ClearWeekSelection): Promise<ClearStreakCount[]> {
    return readContentClearStreaks(this.client, selection)
  }

  readContentJobScores(
    selection: ClearWeekSelection,
    minEquipmentScore: number | undefined
  ): Promise<ClearJobScoreSample[]> {
    return readSelectedContentClearJobScores(this.client, selection, minEquipmentScore)
  }

  readWeekGroupScores(comparison: ClearWeekComparison): Promise<ClearWeekGroupScoreSample[]> {
    return readContentClearWeekGroupScores(this.client, comparison)
  }

  readScoreBands(selection: ClearWeekSelection, minFame: number): Promise<ClearScoreBandCount[]> {
    return readContentClearScoreBands(this.client, selection, minFame)
  }

  readScores(weekStart: Date): Promise<ClearContentScoreSample[]> {
    return readContentClearScores(this.client, weekStart)
  }

  readJobScores(weekStart: Date): Promise<ClearJobScoreSample[]> {
    return readContentClearJobScores(this.client, weekStart)
  }

  readFames(weekStart: Date): Promise<ClearFameSample[]> {
    return readContentClearFames(this.client, weekStart)
  }

  readJobFames(weekStart: Date): Promise<ClearJobFameSample[]> {
    return readContentClearJobFames(this.client, weekStart)
  }

  readRaidTimes(weekStart: Date): Promise<ClearTimeCount[]> {
    return readContentClearRaidTimes(this.client, weekStart)
  }

  readContentWeekSamples(
    week: ClearContentWeek,
    computedSince: Date
  ): Promise<ClearContentWeekSamples | null> {
    return readContentClearWeekSamples(this.client, week, computedSince)
  }

  readOverviewSamples(weekStart: Date): Promise<ClearOverviewWeekSamples | null> {
    return readContentClearOverviewSamples(this.client, weekStart)
  }

  readContentWeekSampleWeeks(): Promise<StoredClearContentWeekSample[]> {
    return readContentClearWeekSampleWeeks(this.client)
  }

  readOverviewSampleWeeks(): Promise<Date[]> {
    return readContentClearOverviewSampleWeeks(this.client)
  }

  readPopulationJobs(minMaxFame: number): Promise<ClearPopulationJob[]> {
    return readClearPopulationJobs(this.client, minMaxFame)
  }

  countPopulationAdventures(minMaxFame: number): Promise<number> {
    return countClearPopulationAdventures(this.client, minMaxFame)
  }

  recordLegionClears(week: LegionClearWeek): Promise<void> {
    return recordLegionContentClears(this.client, week)
  }

  analyzeContentClears(): Promise<void> {
    return analyzeContentClears(this.client)
  }

  recordPopulation(population: ContentClearPopulationInput): Promise<void> {
    return recordContentClearPopulation(this.client, population)
  }

  recordContentWeekSamples(
    week: ClearContentWeek,
    samples: ClearContentWeekSamples,
    computedAt: Date
  ): Promise<void> {
    return recordContentClearWeekSamples(this.client, week, samples, computedAt)
  }

  recordOverviewSamples(
    weekStart: Date,
    samples: ClearOverviewWeekSamples,
    computedAt: Date
  ): Promise<void> {
    return recordContentClearOverviewSamples(this.client, weekStart, samples, computedAt)
  }
}
