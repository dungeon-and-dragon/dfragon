import {
  type DatabaseConfiguration,
  readPackageQuoteHistory,
  readPackageQuotes,
  readGoldExchangeRate,
  createPublicSitePostReader,
  createDatabaseClient,
  createDatabaseAccountStore,
  createDatabaseSimulatorPresetStore,
  createDatabaseAdventureVerificationStore,
  reactivateCharacter,
  takeAdventureNameCheck,
  finishAdventureNameCheck,
  recordAdventureObservation,
  readCharacterCandidateCache,
  readEpicSoulEquipment,
  readItemCatalogDetails,
  readProfessionRecipeVisibility,
  recordItemCatalogDetails,
  saveEpicSoulEquipment,
  verifyDevelopmentConnection,
  writeCharacterCandidateCache
} from '@dfragon/database'
import {
  type NeopleFeature,
  type NeopleMaintenanceGuard,
  type ScheduleNeopleRequest,
  NeopleRequestFailure,
  type NeopleRequestLog,
  type RecordNeopleCall,
  createNeopleClient,
  createNeopleImageClient
} from '@dfragon/neople'
import { AuctionPriceService } from '@dfragon/server-core/application/auction-prices/index.js'
import { NeopleMaintenance } from '@dfragon/server-core/application/neople-maintenance.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CatalogDetailCache } from '@dfragon/server-core/application/character-catalog/ports.js'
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
  DatabaseTimelineSyncRequestRepository,
  DatabaseWorldBossRankingsRepository
} from '#infrastructure/database/index.js'
import {
  createNeopleAdventureBasic,
  createNeopleEpicSoulEquipment,
  createNeopleAvatarPrices,
  createNeopleCharacterImage,
  createNeopleCharacterSearch,
  createNeopleAmplifyListing,
  createNeopleConversionListing,
  createNeopleLastAuctionSale,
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
  createPostgresNeopleBudget,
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

// 후보 캐시와 활성 복구는 서로 연결을 다투지 않고, DB 장애가 응답을 오래 늦추지 않게 한다.
const SHORT_QUERY_POOL = {
  maxConnections: 2,
  connectionTimeoutMs: 2000,
  statementTimeoutMs: 2000,
  queryTimeoutMs: 2500
}

function createDatabaseSubscribers(
  database: DatabaseConfiguration | undefined,
  clientFor: (feature: NeopleFeature) => ReturnType<typeof createNeopleClient>,
  development: boolean,
  discord: RuntimeConfiguration['discord']
): Pick<
  ApiHttpAppOptions,
  | 'account'
  | 'adventureVerification'
  | 'timelineRequests'
  | 'closeDatabase'
  | 'checkReady'
  | 'reactivateCharacter'
  | 'adventureNameChecks'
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
  | 'sitePosts'
  | 'rankingStats'
  | 'worldBossRankings'
  | 'readRecipeVisibility'
  | 'labItems'
  | 'createLabPrices'
  | 'fetchLabItemSale'
  | 'clearStats'
> &
  Pick<
    ApiHttpAppOptions['search'],
    'candidateStore' | 'readAdventureNames' | 'readCharacterScores' | 'searchStoredCharacters'
  > & {
    readQuotes?: NonNullable<ApiHttpAppOptions['packagePrices']>['readQuotes']
    readHistory?: NonNullable<ApiHttpAppOptions['packagePrices']>['readHistory']
    readGoldRate?: NonNullable<ApiHttpAppOptions['packagePrices']>['readGoldRate']
    catalogStore?: CatalogDetailCache
  } {
  if (database === undefined) {
    return {}
  }
  const client = createDatabaseClient(database)
  const candidateCacheClient = createDatabaseClient(database, SHORT_QUERY_POOL)
  const reactivationClient = createDatabaseClient(database, SHORT_QUERY_POOL)
  const statementTimeoutMs = development ? undefined : CLEAR_STATS_STATEMENT_TIMEOUT_MS
  const clearStatsClient = createDatabaseClient(database, {
    ...CLEAR_STATS_POOL,
    statementTimeoutMs
  })
  const account =
    discord !== undefined
      ? {
          repository: createDatabaseAccountStore(client),
          simulatorPresets: createDatabaseSimulatorPresetStore(client),
          discord: createDiscordOAuth(discord),
          webOrigin: discord.webOrigin
        }
      : undefined
  const repository = discord && createDatabaseAdventureVerificationStore(client)
  const fetchEquipment = discord && createNeopleVerificationEquipment(clientFor('verification'))
  const adventureVerification = repository && fetchEquipment && { repository, fetchEquipment }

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

  const neople = clientFor('labPrices')
  const fetchEpicSoulEquipment = createNeopleEpicSoulEquipment(clientFor('epicSoulRecovery'))

  return {
    account,
    adventureVerification,
    timelineRequests,
    checkReady,
    closeDatabase: async () => {
      await Promise.all([
        client.$disconnect(),
        candidateCacheClient.$disconnect(),
        reactivationClient.$disconnect(),
        clearStatsClient.$disconnect()
      ])
    },
    reactivateCharacter: (identity) => reactivateCharacter(reactivationClient, identity),
    adventureNameChecks: {
      take: () => takeAdventureNameCheck(client),
      finish: (check, result) => finishAdventureNameCheck(client, check, result),
      fetchBasic: createNeopleAdventureBasic(clientFor('characterDetails')),
      record: (identity, name, observedAt) =>
        recordAdventureObservation(client, identity, name, observedAt)
    },
    recordCharacterBasic: (basic, observedAt) => characterBasic.recordBasic(basic, observedAt),
    recordCharacterSkillStyle: (style) => characterBasic.recordSkillStyle(style),
    recordCharacterScore: (score) => characterBasic.recordScore(score),
    recordCharacterSetupWarnings: (input) => characterBasic.recordSetupWarnings(input),
    recordCharacterHistory: (history) => characterBasic.recordHistory(history),
    recordCharacterSets: (sets) => characterBasic.recordSets(sets),
    catalogStore: {
      read: (itemIds, since) => readItemCatalogDetails(client, itemIds, since),
      record: (entries) => recordItemCatalogDetails(client, entries)
    },
    epicSoulRecovery: {
      read: (identity) => readEpicSoulEquipment(client, identity),
      save: (identity, equipment, fetchedAt) =>
        saveEpicSoulEquipment(client, identity, equipment, fetchedAt),
      fetch: fetchEpicSoulEquipment
    },
    characterHistory: new DatabaseCharacterHistoryRepository(client),
    candidateStore: {
      read: (characterName, now) =>
        readCharacterCandidateCache(candidateCacheClient, characterName, now),
      write: (characterName, entry, signal) =>
        writeCharacterCandidateCache(candidateCacheClient, characterName, entry, signal)
    },
    readAdventureNames: (characters) => characterSearch.readAdventureNames(characters),
    readCharacterScores: (characters) => characterSearch.readCharacterScores(characters),
    searchStoredCharacters: (input) => characterSearch.searchCharacters(input),
    adventureGuild: new DatabaseAdventureGuildRepository(client),
    adventureSettings: createAdventureSettingsRepository(client, development),
    readQuotes: (slug, revision) => readPackageQuotes(client, slug, revision),
    readHistory: (slug, revision, query) => readPackageQuoteHistory(client, slug, revision, query),
    readGoldRate: (slug, startsAt, endsAt) => readGoldExchangeRate(client, slug, startsAt, endsAt),
    sitePosts: createPublicSitePostReader(client),
    rankingStats: new DatabaseRankingStatsRepository(client),
    worldBossRankings: new DatabaseWorldBossRankingsRepository(client),
    readRecipeVisibility: () => readProfessionRecipeVisibility(client),
    labItems: new DatabaseLabItemRepository(client),
    fetchLabItemSale: createNeopleLastAuctionSale(neople),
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

type ApiNeople = ReturnType<typeof createPostgresNeopleBudget> & {
  maintenance?: NeopleMaintenanceGuard
}

function createApiRequests(development: boolean, connection: ApiNeople) {
  const dispatch = development ? createDevelopmentNeopleScheduler() : undefined
  const active = new Set<Promise<unknown>>()
  const shutdown = new AbortController()
  let closing: Promise<void> | undefined

  // 개발 큐의 대기 시간이 만료돼도 진행 중인 DB 호출과 늦게 받은 lease 반환은 끝까지 기다린다.
  async function track<Result>(task: Promise<Result>): Promise<Result> {
    active.add(task)

    try {
      return await task
    } finally {
      active.delete(task)
    }
  }

  const schedule: ScheduleNeopleRequest = async (request, signal) => {
    if (shutdown.signal.aborted) {
      throw new NeopleRequestFailure('unavailable')
    }

    const combined = signal ? AbortSignal.any([signal, shutdown.signal]) : shutdown.signal

    if (dispatch) {
      return dispatch((onFetch, waiting) => track(request(onFetch, waiting)), combined)
    }

    return track(request(undefined, combined))
  }

  async function drain() {
    shutdown.abort()
    await Promise.allSettled([...active])
    await connection.close()
  }

  return {
    schedule,
    stop: () => shutdown.abort(),
    close() {
      closing ??= drain()

      return closing
    }
  }
}

export function createApiRuntimeOptions(
  configuration: RuntimeConfiguration,
  connection: ApiNeople,
  log?: NeopleRequestLog | RecordNeopleCall,
  createLocalStore = createMaintenanceStore
): ApiHttpAppOptions {
  const {
    schedule,
    stop: stopNeople,
    close: closeNeople
  } = createApiRequests(configuration.development, connection)
  const labIconCacheScope = configuration.development ? 'dev' : undefined
  const maintenanceClient =
    configuration.database && createDatabaseClient(configuration.database, MAINTENANCE_POOL)
  const localStore = maintenanceClient && createLocalStore(maintenanceClient)
  const readMaintenance = configuration.development ? undefined : localStore?.read
  const guard = new NeopleMaintenance(
    configuration.development ? createDevelopmentMaintenanceStore(localStore) : localStore
  )

  const maintenance = connection.maintenance ?? guard

  function clientFor(feature: NeopleFeature) {
    const logging = typeof log === 'function' ? log : log?.forFeature(feature)

    return createNeopleClient(
      configuration.apiKey,
      logging,
      schedule,
      maintenance,
      connection.budget
    )
  }

  const {
    candidateStore,
    readAdventureNames: readCandidateAdventureNames,
    readCharacterScores,
    searchStoredCharacters,
    catalogStore,
    ...database
  } = createDatabaseSubscribers(
    configuration.database,
    clientFor,
    configuration.development,
    configuration.discord
  )

  const fetchProfessionListing = createAuctionListing(clientFor('professionPrices'))
  const searchCharacters = createNeopleCharacterSearch(clientFor('characterSearch'))
  const details = clientFor('characterDetails')
  const fetchDetails = createNeopleCharacterDetails(details)
  const fetchSection = createNeopleCharacterSection(details)
  const fetchCatalogItems = createNeopleCatalog(clientFor('catalog'))
  const catalog = new CatalogService(fetchCatalogItems, catalogStore)
  const fetchCharacterImage = createNeopleCharacterImage(createNeopleImageClient(schedule))
  const fetchShopGrade = createNeopleShopGrade(clientFor('todayGrade'))
  const fetchSoulListing = createNeopleLowestListing(clientFor('soulPrices'))
  const fetchAmplifyListing = createNeopleAmplifyListing(clientFor('amplifyPrices'))
  const fetchConversionListing = createNeopleConversionListing(clientFor('conversionPrices'))
  const findGameItem = createNeopleItemSearch(clientFor('itemSearch'))
  const fetchSkillDetail = createNeopleSkillDetail(clientFor('skillRates'))
  const isMaintenance = () => maintenance.isBlocked()
  const fetchPackagePrices = createNeopleAuctionMarketPrices(clientFor('packagePrices'))

  return {
    search: {
      searchCharacters,
      candidateStore,
      readAdventureNames: readCandidateAdventureNames,
      readCharacterScores,
      searchStoredCharacters
    },
    details: { fetchDetails, fetchSection, catalog },
    ...database,
    stopNeople,
    closeNeople,
    labIconCacheScope,
    fetchCharacterImage,
    todayGrade: { fetchShopGrade },
    soulPrices: { fetchLowestListing: fetchSoulListing },
    amplifyPrices: { fetchLowestListing: fetchAmplifyListing },
    conversionPrices: { fetchLowestListing: fetchConversionListing },
    readMaintenance,
    closeDatabase: async () => {
      await guard.close()
      await Promise.all([maintenanceClient?.$disconnect(), database.closeDatabase?.()])
    },
    packagePrices: {
      readQuotes: database.readQuotes,
      readHistory: database.readHistory,
      readGoldRate: database.readGoldRate,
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
    findGameItem,
    fetchAvatarPrices: createNeopleAvatarPrices(clientFor('avatarPrices')),
    skillRates: {
      fetchSkillDetail,
      moduleDirectory: configuration.skillRatesModuleDirectory
    },
    httpsOptions: configuration.localHttps,
    scoreLibraryPath: configuration.scoreLibraryPath
  }
}

export async function createApiRuntime(
  configuration: RuntimeConfiguration,
  log: NeopleRequestLog,
  environment: NodeJS.ProcessEnv
) {
  const service = configuration.development ? 'api-dev' : 'api'
  const connection = createPostgresNeopleBudget(service, environment)
  let options: ApiHttpAppOptions | undefined

  try {
    options = createApiRuntimeOptions(configuration, connection, log)
    const runtime = await createApiHttpApp(options)

    // 첫 요청이 계산을 기다리지 않게 listen을 기다리지 않고 최신 주를 미리 계산한다.
    runtime.refreshClearStats()

    return runtime
  } catch (error) {
    const close = options?.closeNeople ?? connection.close
    await close().catch(() => undefined)

    throw error
  }
}
