import type {
  ClearAdventureSize,
  ClearContentScoreSample,
  ClearContentWeek,
  ClearContentWeekSamples,
  ClearFameBandCount,
  ClearFameSample,
  ClearFirstWeekCount,
  ClearJobFameSample,
  ClearJobScoreSample,
  ClearOverviewWeekSamples,
  ClearScoreBandCount,
  ClearWeekMoveCount,
  ClearWeekMoveSelection,
  ClearStreakCount,
  ClearTimeCount,
  ClearWeekComparison,
  ClearWeekGroupSample,
  ClearWeekGroupScoreSample,
  ClearWeekRatioCount,
  ClearWeekSelection,
  ContentClearSetting,
  StoredClearPopulation
} from '@dfragon/database'

export interface ClearSampleRepository {
  readAdventureSizes(selection: ClearWeekSelection): Promise<ClearAdventureSize[]>
  readContentJobFames(
    selection: ClearWeekSelection,
    minFame: number | undefined
  ): Promise<ClearJobFameSample[]>
  readContentTimes(selection: ClearWeekSelection): Promise<ClearTimeCount[]>
  readFameBands(selection: ClearWeekSelection, minFame: number): Promise<ClearFameBandCount[]>
  readWeekGroups(comparison: ClearWeekComparison): Promise<ClearWeekGroupSample[]>
  readWeekMoves(selection: ClearWeekMoveSelection): Promise<ClearWeekMoveCount[]>
  readStreaks(selection: ClearWeekSelection): Promise<ClearStreakCount[]>
  readContentJobScores(
    selection: ClearWeekSelection,
    minEquipmentScore: number | undefined
  ): Promise<ClearJobScoreSample[]>
  readWeekGroupScores(comparison: ClearWeekComparison): Promise<ClearWeekGroupScoreSample[]>
  readScoreBands(selection: ClearWeekSelection, minFame: number): Promise<ClearScoreBandCount[]>
  readScores(weekStart: Date): Promise<ClearContentScoreSample[]>
  readJobScores(weekStart: Date): Promise<ClearJobScoreSample[]>
  readFames(weekStart: Date): Promise<ClearFameSample[]>
  readJobFames(weekStart: Date): Promise<ClearJobFameSample[]>
  readRaidTimes(weekStart: Date): Promise<ClearTimeCount[]>
}

export interface ClearStatsRepository extends ClearSampleRepository {
  readCollectedAt(): Promise<Date | null>
  readSettings(): Promise<ContentClearSetting[]>
  readPopulations(): Promise<StoredClearPopulation[]>
  readWeekRatioCounts(): Promise<ClearWeekRatioCount[]>
  readFirstWeeks(contentId: string): Promise<ClearFirstWeekCount[]>
  readContentWeekSamples(
    week: ClearContentWeek,
    computedSince: Date
  ): Promise<ClearContentWeekSamples | null>
  readOverviewSamples(weekStart: Date): Promise<ClearOverviewWeekSamples | null>
}
