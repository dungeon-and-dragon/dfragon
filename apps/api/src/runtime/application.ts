import {
  type DatabaseConfiguration,
  createDatabaseClient,
  createDatabaseAccountStore,
  createDatabaseAdventureVerificationStore,
  readEpicSoulEquipment,
  readProfessionRecipeVisibility,
  saveEpicSoulEquipment,
  verifyDevelopmentConnection
} from '@dfragon/database'
import { type RecordNeopleCall, createNeopleClient, createNeopleImageClient } from '@dfragon/neople'
import { AuctionPriceService } from '@dfragon/server-core/application/auction-prices/index.js'
import { NeopleMaintenance } from '@dfragon/server-core/application/neople-maintenance.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import {
  createNeopleAuctionMarketPrices,
  createNeopleCatalog,
  createNeopleCharacterDetails,
  createNeopleCharacterSection,
  createNeopleLowestListing as createAuctionListing,
  createNeopleLowestLevelListing,
  createNeopleItemSearch
} from '@dfragon/server-core/infrastructure/neople/index.js'
import {
  DatabaseAdventureGuildRepository,
  createAdventureSettingsRepository,
  DatabaseCharacterBasicRepository,
  DatabaseCharacterHistoryRepository,
  DatabaseCharacterSearchRepository,
  DatabaseLabItemRepository,
  DatabaseRankingStatsRepository,
  DatabaseTimelineSyncRequestRepository
} from '#infrastructure/database/index.js'
import {
  createNeopleEpicSoulEquipment,
  createNeopleCharacterImage,
  createNeopleCharacterSearch,
  createNeopleConversionListing,
  createNeopleLowestListing,
  createNeopleShopGrade,
  createNeopleVerificationEquipment,
  createNeopleSkillDetail
} from '#infrastructure/neople/index.js'
import { createDiscordOAuth } from '#infrastructure/discord/index.js'
import { createDevelopmentMaintenanceStore } from '#infrastructure/neople-maintenance.js'
import { fetchPackageMarketManifest } from '#infrastructure/package-market.js'
import { fetchProfessionsCatalog } from '#infrastructure/professions-catalog.js'
import {
  DatabaseAuctionPriceRepository,
  DatabaseClearStatsRepository,
  createMaintenanceStore
} from '@dfragon/server-core/infrastructure/database/index.js'
import { type ApiHttpAppOptions, createApiHttpApp } from './api-app.js'
import type { readRuntimeConfiguration } from './configuration.js'
import { createDevelopmentNeopleScheduler } from './development-neople.js'

type RuntimeConfiguration = Awaited<ReturnType<typeof readRuntimeConfiguration>>

// 클리어 통계는 계산을 한 번에 하나씩 돌리고(연결 1개), 마지막 수집 시각 읽기에 1개를 남긴다. 따로 둔 풀이라 통계 쿼리가
// 오래 걸려도 다른 경로의 연결을 잡지 않는다. pg 기본값은 연결을 끝없이 기다리므로 대기에도 상한을 둔다.
// 운영의 첫 계산은 쿼리 12개를 함께 보낸 상세 하나가 길어야 55초였으므로, 쿼리 하나가 3분을 넘으면 비정상으로 보고 끊는다.
const CLEAR_STATS_POOL = {
  maxConnections: 2,
  connectionTimeoutMs: 10_000
}
const CLEAR_STATS_STATEMENT_TIMEOUT_MS = 180_000

// 일정과 긴급점검 기록을 함께 읽는다. 다른 쿼리가 풀을 다 써도 캐시 응답을 오래 붙잡지 않는다.
const MAINTENANCE_POOL = {
  maxConnections: 2,
  connectionTimeoutMs: 2000,
  statementTimeoutMs: 2000
}

function createDatabaseSubscribers(
  database: DatabaseConfiguration | undefined,
  neople: ReturnType<typeof createNeopleClient>,
  development: boolean,
  discord: RuntimeConfiguration['discord']
): Pick<
  ApiHttpAppOptions,
  | 'account'
  | 'adventureVerification'
  | 'timelineRequests'
  | 'closeDatabase'
  | 'checkReady'
  | 'recordCharacterBasic'
  | 'recordCharacterSkillStyle'
  | 'recordCharacterScore'
  | 'recordCharacterSetupWarnings'
  | 'recordCharacterHistory'
  | 'recordCharacterSets'
  | 'epicSoulRecovery'
  | 'characterHistory'
  | 'adventureGuild'
  | 'adventureSettings'
  | 'rankingStats'
  | 'readRecipeVisibility'
  | 'labItems'
  | 'createLabPrices'
  | 'clearStats'
> &
  Pick<
    ApiHttpAppOptions['search'],
    'readAdventureNames' | 'readCharacterScores' | 'searchStoredCharacters'
  > {
  if (database === undefined) {
    return {}
  }
  const client = createDatabaseClient(database)
  const statementTimeoutMs = development ? undefined : CLEAR_STATS_STATEMENT_TIMEOUT_MS
  const clearStatsClient = createDatabaseClient(database, {
    ...CLEAR_STATS_POOL,
    statementTimeoutMs
  })
  const account =
    discord !== undefined
      ? {
          repository: createDatabaseAccountStore(client),
          discord: createDiscordOAuth(discord),
          webOrigin: discord.webOrigin
        }
      : undefined
  const adventureVerification =
    discord !== undefined
      ? {
          repository: createDatabaseAdventureVerificationStore(client),
          fetchEquipment: createNeopleVerificationEquipment(neople)
        }
      : undefined
  const characterBasic = new DatabaseCharacterBasicRepository(client)
  const characterSearch = new DatabaseCharacterSearchRepository(client)
  const timelineRequests = development
    ? undefined
    : new DatabaseTimelineSyncRequestRepository(client)

  let checking: Promise<void> | undefined
  const checkReady = development
    ? () => {
        checking ??= verifyDevelopmentConnection(database).finally(() => {
          checking = undefined
        })

        return checking
      }
    : undefined

  return {
    account,
    adventureVerification,
    timelineRequests,
    checkReady,
    closeDatabase: async () => {
      await Promise.all([client.$disconnect(), clearStatsClient.$disconnect()])
    },
    recordCharacterBasic: (basic) => characterBasic.recordBasic(basic),
    recordCharacterSkillStyle: (style) => characterBasic.recordSkillStyle(style),
    recordCharacterScore: (score) => characterBasic.recordScore(score),
    recordCharacterSetupWarnings: (input) => characterBasic.recordSetupWarnings(input),
    recordCharacterHistory: (history) => characterBasic.recordHistory(history),
    recordCharacterSets: (sets) => characterBasic.recordSets(sets),
    epicSoulRecovery: {
      read: (identity) => readEpicSoulEquipment(client, identity),
      save: (identity, equipment, fetchedAt) =>
        saveEpicSoulEquipment(client, identity, equipment, fetchedAt),
      fetch: createNeopleEpicSoulEquipment(neople)
    },
    characterHistory: new DatabaseCharacterHistoryRepository(client),
    readAdventureNames: (characters) => characterSearch.readAdventureNames(characters),
    readCharacterScores: (characters) => characterSearch.readCharacterScores(characters),
    searchStoredCharacters: (input) => characterSearch.searchCharacters(input),
    adventureGuild: new DatabaseAdventureGuildRepository(client),
    adventureSettings: createAdventureSettingsRepository(client, development),
    rankingStats: new DatabaseRankingStatsRepository(client),
    readRecipeVisibility: () => readProfessionRecipeVisibility(client),
    labItems: new DatabaseLabItemRepository(client),
    createLabPrices: (reportSaveFailure) =>
      new AuctionPriceService(
        new DatabaseAuctionPriceRepository(client),
        createAuctionListing(neople),
        createNeopleLowestLevelListing(neople),
        createNeopleItemSearch(neople),
        reportSaveFailure
      ),
    clearStats: new DatabaseClearStatsRepository(clearStatsClient)
  }
}

export function createApiRuntimeOptions(
  configuration: RuntimeConfiguration,
  recordNeopleCall?: RecordNeopleCall,
  createLocalStore = createMaintenanceStore
): ApiHttpAppOptions {
  const schedule = configuration.development ? createDevelopmentNeopleScheduler() : undefined
  const labIconCacheScope = configuration.development ? 'dev' : undefined
  const maintenanceClient =
    configuration.database && createDatabaseClient(configuration.database, MAINTENANCE_POOL)
  const localStore = maintenanceClient && createLocalStore(maintenanceClient)
  const readMaintenance = configuration.development ? undefined : localStore?.read
  const maintenance = new NeopleMaintenance(
    configuration.development ? createDevelopmentMaintenanceStore(localStore) : localStore
  )

  const neople = createNeopleClient(configuration.apiKey, recordNeopleCall, schedule, maintenance)
  const {
    readAdventureNames: readCandidateAdventureNames,
    readCharacterScores,
    searchStoredCharacters,
    ...database
  } = createDatabaseSubscribers(
    configuration.database,
    neople,
    configuration.development,
    configuration.discord
  )

  const isMaintenance = () => maintenance.isBlocked()
  const fetchProfessionListing = createAuctionListing(neople)
  const fetchPackagePrices = createNeopleAuctionMarketPrices(neople)

  return {
    search: {
      searchCharacters: createNeopleCharacterSearch(neople),
      readAdventureNames: readCandidateAdventureNames,
      readCharacterScores,
      searchStoredCharacters
    },
    details: {
      fetchDetails: createNeopleCharacterDetails(neople),
      fetchSection: createNeopleCharacterSection(neople),
      catalog: new CatalogService(createNeopleCatalog(neople))
    },
    ...database,
    readMaintenance,
    closeDatabase: async () => {
      await maintenance.close()
      await Promise.all([maintenanceClient?.$disconnect(), database.closeDatabase?.()])
    },
    labIconCacheScope,
    fetchCharacterImage: createNeopleCharacterImage(createNeopleImageClient(schedule)),
    todayGrade: { fetchShopGrade: createNeopleShopGrade(neople) },
    soulPrices: { fetchLowestListing: createNeopleLowestListing(neople) },
    conversionPrices: { fetchLowestListing: createNeopleConversionListing(neople) },
    packagePrices: {
      fetchManifest: () => fetchPackageMarketManifest(configuration.packageMarketUrl),
      fetchPrices: fetchPackagePrices,
      isMaintenance
    },
    professionPrices: {
      showAllRecipesWhenEmpty: configuration.development,
      fetchCatalog: () => fetchProfessionsCatalog(configuration.professionsCatalogUrl),
      isMaintenance,
      fetchLowestListing: fetchProfessionListing
    },
    findGameItem: createNeopleItemSearch(neople),
    skillRates: {
      fetchSkillDetail: createNeopleSkillDetail(neople),
      moduleDirectory: configuration.skillRatesModuleDirectory
    },
    httpsOptions: configuration.localHttps,
    scoreLibraryPath: configuration.scoreLibraryPath
  }
}

export async function createApiRuntime(
  configuration: RuntimeConfiguration,
  recordNeopleCall: RecordNeopleCall
) {
  const runtime = await createApiHttpApp(createApiRuntimeOptions(configuration, recordNeopleCall))

  // 첫 요청이 계산을 기다리지 않게 listen을 기다리지 않고 최신 주를 미리 계산한다. 실패는 진단 code로 남고 던지지 않는다.
  runtime.refreshClearStats()

  return runtime
}
