import { setTimeout } from 'node:timers/promises'
import type { DatabaseClient } from '@dfragon/database'
import type {
  ClearCollectionPorts,
  CreateClearTimeline
} from '#application/content-clears/ports.js'
import {
  createClearRecordBackfillJob,
  createClearWeekSampleJob,
  createContentClearCollectionJob,
  createClearLiveCollectionJob,
  ContentClearCollectionService,
  ClearLiveCollectionService,
  ClearRecordBackfillService,
  ClearWeekSampleService
} from '#application/content-clears/index.js'
import {
  DatabaseAuctionPriceRepository,
  DatabaseClearStatsRepository,
  DatabaseItemDictionaryRepository
} from '@dfragon/server-core/infrastructure/database/index.js'
import { AuctionPriceService } from '@dfragon/server-core/application/auction-prices/index.js'
import type {
  FetchLowestLevelListing,
  FetchLowestListing,
  FindItem
} from '@dfragon/server-core/application/auction-prices/ports.js'
import { ItemDictionaryService } from '@dfragon/server-core/application/item-dictionary/index.js'
import {
  parseCharacterSets,
  parseCharacterSkillStyle
} from '@dfragon/server-core/infrastructure/neople/index.js'
import type { FetchItemDetails } from '@dfragon/server-core/application/item-dictionary/ports.js'
import { createItemDictionaryFillJob } from '#application/item-dictionary/index.js'
import {
  createAuctionPriceJob,
  createLabCandidatePriceJob
} from '#application/auction-prices/index.js'
import { createLabCandidateWearCountJob } from '#application/lab-candidates/index.js'
import {
  DatabaseAcquisitionItemRepository,
  DatabaseCharacterActivityRepository,
  DatabaseClearCollectionRepository,
  DatabaseClearRecordBackfillRepository,
  DatabaseCollectionRepository,
  DatabaseEquipmentAdoptionSnapshotRepository,
  DatabaseEquipmentRefetchRepository,
  DatabaseSkillAdoptionHistorySnapshotRepository,
  DatabaseSkillChainBackfillRepository,
  DatabaseSkillStyleCollectionRepository,
  DatabaseStatsJobRepository,
  DatabaseJobRunCleanupRepository,
  DatabaseLabCandidatePriceRepository,
  DatabaseLabCandidateWearCountRepository,
  DatabaseLabItemRepository,
  DatabaseScoreCalculationRepository
} from '#infrastructure/database/index.js'
import type { SkillStyleCollectionPorts } from '#application/ranking-stats/ports.js'
import {
  EquipmentAdoptionSnapshotService,
  SkillAdoptionHistorySnapshotService,
  SkillChainBackfillService,
  SkillStyleCollectionService,
  createSkillChainBackfillJob,
  createSkillStyleCollectionJob,
  createSkillStyleRefetchJob,
  StatsJobService,
  createCharacterStatsJob,
  createEquipmentAdoptionPatchRefreshJob,
  createEquipmentAdoptionSnapshotJob,
  createItemAdoptionJob,
  createSetAdoptionJob,
  createSkillAdoptionHistorySnapshotJob,
  createSkillAdoptionJob,
  createSkillAdoptionPatchRefreshJob,
  createSkillAdoptionSnapshotJob
} from '#application/ranking-stats/index.js'
import {
  type JobDefinition,
  JobRunCleanupService,
  createJobRunCleanupJob
} from '#application/jobs/index.js'
import type { FetchEquipment, ScoreCalculationPorts } from '#application/character-score/ports.js'
import type { CharacterActivityPorts } from '#application/character-activity/ports.js'
import {
  CharacterActivityService,
  createFameRefreshJob,
  createInactiveRecheckJob
} from '#application/character-activity/index.js'
import type { CharacterDiscoveryPorts } from '#application/character-collection/ports.js'
import {
  CharacterDiscoveryService,
  createCharacterDiscoveryJob
} from '#application/character-collection/index.js'
import {
  SCORE_CALCULATION_JOB_NAME,
  ScoreCalculationService,
  createEquipmentRefetchJob,
  EquipmentRefetchService,
  createScoreCalculationJob
} from '#application/character-score/index.js'

type ClockKey = 'now' | 'pause'

export type WorkerJobDependencies = Omit<ClearCollectionPorts, ClockKey> &
  Omit<SkillStyleCollectionPorts, ClockKey> &
  Omit<CharacterDiscoveryPorts, ClockKey> &
  Omit<CharacterActivityPorts, ClockKey> & {
    createFetchRecordTimeline: CreateClearTimeline
    fetchItemDetails: FetchItemDetails
    fetchLowestListing: FetchLowestListing
    fetchLowestLevelListing: FetchLowestLevelListing
    findItem: FindItem
    fetchEquipment: FetchEquipment
    score: Omit<ScoreCalculationPorts, ClockKey> & { schedule?: string }
  }

export type WorkerJobClients = {
  client: DatabaseClient
  activityClient: DatabaseClient
  scoreClient: DatabaseClient
}

export function createWorkerJobs(
  { client, activityClient, scoreClient }: WorkerJobClients,
  collection: WorkerJobDependencies
): JobDefinition[] {
  const clock = { now: () => new Date(), pause: (ms: number) => setTimeout(ms) }
  const retry = { ...clock, isKeyUnavailable: collection.isKeyUnavailable }
  const {
    createFetchTimeline,
    createFetchRecordTimeline,
    fetchSkillStyle,
    fetchItemDetails,
    fetchLowestListing,
    fetchLowestLevelListing,
    findItem,
    fetchEquipment,
    readTargets,
    readTopFame,
    fetchFamePage,
    fetchLatestActivity,
    fetchBasic,
    readConcurrency,
    report
  } = collection
  const { schedule: scoreSchedule, ...score } = collection.score

  const cleanupService = new JobRunCleanupService(new DatabaseJobRunCleanupRepository(client))
  const clearCollectionService = new ContentClearCollectionService(
    new DatabaseClearCollectionRepository(client),
    { createFetchTimeline, readConcurrency, report, ...retry }
  )
  const liveCollectionService = new ClearLiveCollectionService(
    new DatabaseClearCollectionRepository(client),
    { createFetchTimeline, readConcurrency, report, ...retry }
  )
  const recordBackfillService = new ClearRecordBackfillService(
    new DatabaseClearRecordBackfillRepository(client),
    { createFetchTimeline: createFetchRecordTimeline, readConcurrency, report, ...retry }
  )
  const weekSampleService = new ClearWeekSampleService(
    new DatabaseClearStatsRepository(client),
    clock.now
  )
  const skillStyleService = new SkillStyleCollectionService(
    new DatabaseSkillStyleCollectionRepository(client),
    { fetchSkillStyle, readConcurrency, report, ...retry }
  )
  const skillChainService = new SkillChainBackfillService(
    new DatabaseSkillChainBackfillRepository(client),
    parseCharacterSkillStyle
  )
  const discoveryService = new CharacterDiscoveryService(new DatabaseCollectionRepository(client), {
    readTargets,
    readTopFame,
    fetchFamePage,
    readConcurrency,
    report,
    pause: clock.pause
  })
  const activityService = new CharacterActivityService(
    new DatabaseCharacterActivityRepository(activityClient),
    { fetchLatestActivity, fetchBasic, readConcurrency, report, ...retry }
  )
  const statsService = new StatsJobService(new DatabaseStatsJobRepository(client))
  const skillAdoptionHistoryService = new SkillAdoptionHistorySnapshotService(
    new DatabaseSkillAdoptionHistorySnapshotRepository(client),
    { parseSkillStyle: parseCharacterSkillStyle, now: clock.now }
  )
  const equipmentAdoptionService = new EquipmentAdoptionSnapshotService(
    new DatabaseEquipmentAdoptionSnapshotRepository(client),
    { parseSets: parseCharacterSets, now: clock.now }
  )
  const itemDictionary = new ItemDictionaryService(
    new DatabaseItemDictionaryRepository(client),
    fetchItemDetails
  )
  const auctionPrices = new AuctionPriceService(
    new DatabaseAuctionPriceRepository(client),
    fetchLowestListing,
    fetchLowestLevelListing,
    findItem
  )
  const scoreRepository = new DatabaseScoreCalculationRepository(
    scoreClient,
    SCORE_CALCULATION_JOB_NAME
  )
  const scoreService = new ScoreCalculationService(scoreRepository, { ...score, ...retry })
  const equipmentRefetchService = new EquipmentRefetchService(
    new DatabaseEquipmentRefetchRepository(scoreClient, scoreRepository),
    {
      fetchEquipment,
      readConcurrency,
      parseBasic: score.parseBasic,
      parseSets: score.parseSets,
      report,
      ...retry
    }
  )

  return [
    createJobRunCleanupJob(cleanupService),
    createContentClearCollectionJob(clearCollectionService),
    createClearLiveCollectionJob(liveCollectionService),
    createClearRecordBackfillJob(recordBackfillService),
    createClearWeekSampleJob(weekSampleService),
    createSkillStyleCollectionJob(skillStyleService),
    createSkillStyleRefetchJob(skillStyleService),
    createSkillChainBackfillJob(skillChainService),
    createCharacterDiscoveryJob(discoveryService),
    createFameRefreshJob(activityService),
    createInactiveRecheckJob(activityService),
    createCharacterStatsJob(statsService),
    createSkillAdoptionJob(statsService),
    createSkillAdoptionSnapshotJob(statsService),
    createSkillAdoptionHistorySnapshotJob(skillAdoptionHistoryService),
    createSkillAdoptionPatchRefreshJob(statsService),
    createEquipmentAdoptionSnapshotJob(equipmentAdoptionService),
    createEquipmentAdoptionPatchRefreshJob(equipmentAdoptionService),
    createSetAdoptionJob(statsService),
    createItemAdoptionJob(statsService),
    createScoreCalculationJob(scoreService, scoreSchedule),
    createEquipmentRefetchJob(equipmentRefetchService),
    createItemDictionaryFillJob(new DatabaseAcquisitionItemRepository(client), itemDictionary),
    createAuctionPriceJob(new DatabaseLabItemRepository(client), auctionPrices),
    createLabCandidatePriceJob(new DatabaseLabCandidatePriceRepository(client), auctionPrices),
    createLabCandidateWearCountJob(new DatabaseLabCandidateWearCountRepository(client))
  ]
}
