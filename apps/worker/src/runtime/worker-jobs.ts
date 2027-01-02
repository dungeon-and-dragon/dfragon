import { createPackagePriceJob, type PackageMarket } from '#application/package-prices/index.js'
import {
  reserveGoldExchangeRate,
  saveGoldExchangeRate,
  savePackageQuotes,
  savePackageQuotesWithHistory,
  type DatabaseClient
} from '@dfragon/database'
import { createGoldExchangeRateJob } from '#application/gold-exchange-rates/index.js'
import { readGoldSaleListings } from '#infrastructure/gold-exchange-rates/index.js'
import { DatabaseItemDictionaryRepository } from '@dfragon/server-core/infrastructure/database/index.js'
import { ItemDictionaryService } from '@dfragon/server-core/application/item-dictionary/index.js'
import type { FetchItemDetails } from '@dfragon/server-core/application/item-dictionary/ports.js'
import { createItemDictionaryFillJob } from '#application/item-dictionary/index.js'
import {
  createNotificationJob,
  NotificationService,
  createMaintenanceJob,
  MaintenanceService,
  createNewsJob,
  NewsService
} from '#application/maintenance/index.js'
import {
  createDiscordSender,
  DnfMaintenanceNotices,
  DnfNewsPages
} from '#infrastructure/notices/index.js'
import { createLabCandidateWearCountJob } from '#application/lab-candidates/index.js'
import {
  DatabaseAcquisitionItemRepository,
  DatabaseStatsJobRepository,
  DatabaseJobRunCleanupRepository,
  DatabaseLabCandidateWearCountRepository,
  DatabaseNotificationRepository,
  DatabaseMaintenanceRepository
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
  waitUntilAvailable: () => Promise<void>
  market: PackageMarket
  fetchItemDetails: FetchItemDetails
}

export function createWorkerJobs(
  client: DatabaseClient,
  { waitUntilAvailable, fetchItemDetails, market }: WorkerJobDependencies
): JobDefinition[] {
  const cleanupService = new JobRunCleanupService(new DatabaseJobRunCleanupRepository(client))
  const statsService = new StatsJobService(new DatabaseStatsJobRepository(client))
  const itemDictionary = new ItemDictionaryService(
    new DatabaseItemDictionaryRepository(client),
    fetchItemDetails
  )

  const notices = new DnfMaintenanceNotices()
  const maintenance = new DatabaseMaintenanceRepository(client)
  const maintenanceService = new MaintenanceService(notices, maintenance)
  const newsService = new NewsService(notices, new DnfNewsPages(), maintenance)

  const sender = createDiscordSender(process.env.SERIASHOP_DISCORD_WEBHOOK_URL_FILE)
  const notifications = new NotificationService(new DatabaseNotificationRepository(client), sender)

  const jobs: JobDefinition[] = [
    createPackagePriceJob(market, (slug, revision, quotes, scheduledAt) => {
      if (scheduledAt === null) {
        return savePackageQuotes(client, slug, revision, quotes)
      }

      return savePackageQuotesWithHistory(client, slug, revision, scheduledAt, quotes)
    }),
    createGoldExchangeRateJob({
      readListings: readGoldSaleListings,
      reserve: (slug, scheduledAt, trigger) =>
        reserveGoldExchangeRate(client, slug, scheduledAt, trigger),
      save: (slug, scheduledAt, rate) => saveGoldExchangeRate(client, slug, scheduledAt, rate)
    }),
    createJobRunCleanupJob(cleanupService),
    createMaintenanceJob(maintenanceService),
    createNewsJob(newsService),
    createNotificationJob(notifications),
    createSkillAdoptionJob(statsService),
    createSetAdoptionJob(statsService),
    createItemAdoptionJob(statsService),
    createItemDictionaryFillJob(new DatabaseAcquisitionItemRepository(client), itemDictionary),
    createLabCandidateWearCountJob(new DatabaseLabCandidateWearCountRepository(client))
  ]

  return jobs.map((job) => {
    if (job.neopleApi === null) {
      return job
    }

    return {
      ...job,
      async run(args, context) {
        await waitUntilAvailable()

        return job.run(args, context)
      }
    }
  })
}
