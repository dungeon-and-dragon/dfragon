import {
  type DatabaseConfiguration,
  createSitePostStore,
  createDatabaseClient
} from '@dfragon/database'
import {
  createDatabaseSimulatorCatalogRepository,
  DatabaseAuctionOrbRepository,
  DatabaseCollectionRepository,
  DatabaseContentClearSettingRepository,
  DatabaseJobRepository,
  DatabaseLabCandidateRepository,
  DatabaseLabCurrencyRepository,
  DatabaseLabItemDetailRepository,
  DatabaseLabItemRepository,
  DatabaseMemberRepository,
  DatabasePatchSkillRepository,
  DatabaseProfessionRecipeRepository,
  DatabaseQueueRepository,
  DatabaseSearchFilterRepository,
  DatabaseStatsSettingRepository
} from '#infrastructure/database/index.js'
import { createOpsHttpApp } from './ops-app.js'

export function createOpsRuntime(database: DatabaseConfiguration) {
  const client = createDatabaseClient(database)
  const queues = new DatabaseQueueRepository(client)

  return createOpsHttpApp({
    simulatorCatalog: createDatabaseSimulatorCatalogRepository(client),
    auctionOrbs: new DatabaseAuctionOrbRepository(client),
    sitePosts: createSitePostStore(client),
    jobs: new DatabaseJobRepository(client),
    members: new DatabaseMemberRepository(client),
    readQueueCounts: () => queues.readCounts(),
    collection: new DatabaseCollectionRepository(client),
    contentClearSettings: new DatabaseContentClearSettingRepository(client),
    labItems: new DatabaseLabItemRepository(client),
    labCurrencies: new DatabaseLabCurrencyRepository(client),
    labItemDetails: new DatabaseLabItemDetailRepository(client),
    labCandidates: new DatabaseLabCandidateRepository(client),
    professionRecipes: new DatabaseProfessionRecipeRepository(client),
    patchSkills: new DatabasePatchSkillRepository(client),
    searchFilters: new DatabaseSearchFilterRepository(client),
    statsSettings: new DatabaseStatsSettingRepository(client),
    close: () => client.$disconnect()
  })
}
