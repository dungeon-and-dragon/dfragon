import type { DatabaseClient } from '@dfragon/database'
import {
  DatabaseAuctionPriceRepository,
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
import { createAuctionPriceJob } from '#application/auction-prices/index.js'
import { createLabCandidateWearCountJob } from '#application/lab-candidates/index.js'
import {
  DatabaseAcquisitionItemRepository,
  DatabaseEquipmentAdoptionSnapshotRepository,
  DatabaseSkillAdoptionHistorySnapshotRepository,
  DatabaseSkillChainBackfillRepository,
  DatabaseStatsJobRepository,
  DatabaseJobRunCleanupRepository,
  DatabaseLabCandidateWearCountRepository,
  DatabaseLabItemRepository
} from '#infrastructure/database/index.js'
import {
  EquipmentAdoptionSnapshotService,
  SkillAdoptionHistorySnapshotService,
  SkillChainBackfillService,
  createSkillChainBackfillJob,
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

export type WorkerJobDependencies = {
  fetchItemDetails: FetchItemDetails
  fetchLowestListing: FetchLowestListing
  fetchLowestLevelListing: FetchLowestLevelListing
  findItem: FindItem
}

export function createWorkerJobs(
  client: DatabaseClient,
  { fetchItemDetails, fetchLowestListing, fetchLowestLevelListing, findItem }: WorkerJobDependencies
): JobDefinition[] {
  const now = () => new Date()
  const cleanupService = new JobRunCleanupService(new DatabaseJobRunCleanupRepository(client))
  const skillChainService = new SkillChainBackfillService(
    new DatabaseSkillChainBackfillRepository(client),
    parseCharacterSkillStyle
  )
  const statsService = new StatsJobService(new DatabaseStatsJobRepository(client))
  const skillAdoptionHistoryService = new SkillAdoptionHistorySnapshotService(
    new DatabaseSkillAdoptionHistorySnapshotRepository(client),
    { parseSkillStyle: parseCharacterSkillStyle, now }
  )
  const equipmentAdoptionService = new EquipmentAdoptionSnapshotService(
    new DatabaseEquipmentAdoptionSnapshotRepository(client),
    { parseSets: parseCharacterSets, now }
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

  return [
    createJobRunCleanupJob(cleanupService),
    createSkillChainBackfillJob(skillChainService),
    createCharacterStatsJob(statsService),
    createSkillAdoptionJob(statsService),
    createSkillAdoptionSnapshotJob(statsService),
    createSkillAdoptionHistorySnapshotJob(skillAdoptionHistoryService),
    createSkillAdoptionPatchRefreshJob(statsService),
    createEquipmentAdoptionSnapshotJob(equipmentAdoptionService),
    createEquipmentAdoptionPatchRefreshJob(equipmentAdoptionService),
    createSetAdoptionJob(statsService),
    createItemAdoptionJob(statsService),
    createItemDictionaryFillJob(new DatabaseAcquisitionItemRepository(client), itemDictionary),
    createAuctionPriceJob(new DatabaseLabItemRepository(client), auctionPrices),
    createLabCandidateWearCountJob(new DatabaseLabCandidateWearCountRepository(client))
  ]
}
