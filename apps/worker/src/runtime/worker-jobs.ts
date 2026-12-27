import type { DatabaseClient } from '@dfragon/database'
import { DatabaseItemDictionaryRepository } from '@dfragon/server-core/infrastructure/database/index.js'
import { ItemDictionaryService } from '@dfragon/server-core/application/item-dictionary/index.js'
import type { FetchItemDetails } from '@dfragon/server-core/application/item-dictionary/ports.js'
import { createItemDictionaryFillJob } from '#application/item-dictionary/index.js'
import { createLabCandidateWearCountJob } from '#application/lab-candidates/index.js'
import {
  DatabaseAcquisitionItemRepository,
  DatabaseStatsJobRepository,
  DatabaseJobRunCleanupRepository,
  DatabaseLabCandidateWearCountRepository
} from '#infrastructure/database/index.js'
import {
  StatsJobService,
  createItemAdoptionJob,
  createSetAdoptionJob,
  createSkillAdoptionJob
} from '#application/ranking-stats/index.js'
import {
  type JobDefinition,
  JobRunCleanupService,
  createJobRunCleanupJob
} from '#application/jobs/index.js'

export type WorkerJobDependencies = {
  fetchItemDetails: FetchItemDetails
}

export function createWorkerJobs(
  client: DatabaseClient,
  { fetchItemDetails }: WorkerJobDependencies
): JobDefinition[] {
  const cleanupService = new JobRunCleanupService(new DatabaseJobRunCleanupRepository(client))
  const statsService = new StatsJobService(new DatabaseStatsJobRepository(client))
  const itemDictionary = new ItemDictionaryService(
    new DatabaseItemDictionaryRepository(client),
    fetchItemDetails
  )

  return [
    createJobRunCleanupJob(cleanupService),
    createSkillAdoptionJob(statsService),
    createSetAdoptionJob(statsService),
    createItemAdoptionJob(statsService),
    createItemDictionaryFillJob(new DatabaseAcquisitionItemRepository(client), itemDictionary),
    createLabCandidateWearCountJob(new DatabaseLabCandidateWearCountRepository(client))
  ]
}
