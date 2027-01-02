import type { PublicSitePosts } from '#application/site-posts/index.js'
import { randomInt, randomUUID } from 'node:crypto'
import type { TimelineCharacter } from '@dfragon/database'
import type { AuctionPriceService } from '@dfragon/server-core/application/auction-prices/index.js'
import type { MaintenanceStore } from '@dfragon/server-core/application/neople-maintenance.js'
import type { NeopleStageTimings } from '@dfragon/server-core/application/character-detail/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ReportCode } from '@dfragon/http-server'
import { neopleCharacterImageUrl } from '@dfragon/neople'
import { AccountService, createSimulatorPresetService } from '#application/account/index.js'
import type { DiscordOAuth } from '#application/account/ports.js'
import type {
  AccountRepository,
  SimulatorPresetRepository
} from '#application/account/repository.js'
import { AdventureVerificationService } from '#application/adventure-verification/index.js'
import { AvatarPricesService } from '#application/avatar-prices/index.js'
import type { FetchAvatarPrices } from '#application/avatar-prices/ports.js'
import type { FetchVerificationEquipment } from '#application/adventure-verification/ports.js'
import type { AdventureVerificationRepository } from '#application/adventure-verification/repository.js'
import { accountTokens } from '#infrastructure/discord/index.js'
import type {
  AdventureGuildRepository,
  AdventureSettingsRepository
} from '#application/adventure-guild/repository.js'
import {
  AdventureGuildService,
  AdventureSettingsService,
  AdventureSetupWarningRefresh,
  startAdventureNameChecks,
  emptyAdventureGuildRepository,
  noSeasonBackfill
} from '#application/adventure-guild/index.js'
import type { AdventureNameChecks } from '#application/adventure-guild/ports.js'
import type { CharacterBasicRepository } from '#application/character-basic/repository.js'
import {
  type CharacterHistoryRepository,
  emptyCharacterHistoryRepository
} from '#application/character-history/repository.js'
import { CharacterHistoryService } from '#application/character-history/index.js'
import { CharacterBasicService } from '#application/character-basic/index.js'
import {
  type CharacterDetailDependencies,
  CharacterDetailService
} from '#application/character-detail/index.js'
import {
  type EpicSoulRecoveryDependencies,
  EpicSoulRecoveryService
} from '#application/epic-soul-recovery/index.js'
import { EquipmentSimulationService } from '#application/equipment-simulation/index.js'
import type { FetchCharacterImage } from '#application/character-image/ports.js'
import { CharacterImageService } from '#application/character-image/index.js'
import { ItemDetailService } from '#application/item-detail/index.js'
import type { SearchCharacters } from '#application/character-search/ports.js'
import type {
  CharacterCandidateCacheStore,
  CharacterSearchRepository
} from '#application/character-search/repository.js'
import {
  CharacterSearchService,
  emptyCharacterSearchRepository
} from '#application/character-search/index.js'
import { TimelineSyncRequestService } from '#application/character-timeline/index.js'
import type { TimelineSyncRequestRepository } from '#application/character-timeline/repository.js'
import type { ClearStatsRepository } from '@dfragon/server-core/application/content-clears/repository.js'
import { ClearStatsService, emptyClearStatsRepository } from '#application/content-clears/index.js'
import type { LabItemRepository } from '#application/lab-items/repository.js'
import { LabItemService, emptyLabItemRepository } from '#application/lab-items/index.js'
import type { FetchLastAuctionSale, FindGameItem } from '#application/lab-items/ports.js'
import type { RankingStatsRepository } from '#application/ranking-stats/repository.js'
import {
  RankingStatsService,
  emptyRankingStatsRepository
} from '#application/ranking-stats/index.js'
import {
  WorldBossRankingsService,
  emptyWorldBossRankingsRepository
} from '#application/world-boss-rankings/index.js'
import type { WorldBossRankingsRepository } from '#application/world-boss-rankings/repository.js'
import { AmplifyPriceService } from '#application/amplify-prices/index.js'
import { ConversionPriceService } from '#application/conversion-prices/index.js'
import { PackagePricesService } from '#application/package-prices/index.js'
import type { PackagePriceDependencies } from '#application/package-prices/ports.js'
import { ProfessionsService } from '#application/professions/index.js'
import type { ProfessionPriceDependencies } from '#application/professions/ports.js'
import type { ReadRecipeVisibility } from '#application/professions/repository.js'
import { SkillCodeService } from '#application/skill-codes/index.js'
import type { FetchSkillDetail, SkillRatesModule } from '#application/skill-rates/ports.js'
import { SkillDetailCache, SkillRatesService } from '#application/skill-rates/index.js'
import type { FetchLowestListing } from '#application/soul-prices/ports.js'
import { SoulPriceService } from '#application/soul-prices/index.js'
import type { FetchShopGrade } from '#application/today-grade/ports.js'
import { TodayGradeService } from '#application/today-grade/index.js'
import { CharacterFetched } from '#domain/character-events.js'
import { type EnchantCardRow, indexEnchantCards } from '#domain/equipment-simulation/index.js'
import { AmplifyPriceFailure } from '#domain/amplify-prices/index.js'
import { ConversionPriceFailure } from '#domain/conversion-prices/index.js'
import { SoulPriceFailure } from '#domain/soul-prices/index.js'
import { readApiBuildInfo } from '#infrastructure/build-info.js'
import {
  parseCharacterBasic,
  parseCharacterSets,
  parseCharacterSkillStyle
} from '@dfragon/server-core/infrastructure/neople/index.js'
import { createNeopleCharacterImage } from '#infrastructure/neople/index.js'
import {
  loadEnchantCardRows,
  loadSkillCodeDecoder,
  loadSkillRatesModule
} from '#infrastructure/skill-rates/index.js'
import {
  type ScoreEngineOptions,
  createScoreEngine
} from '@dfragon/server-core/infrastructure/score/index.js'

export interface ApiServicesOptions {
  readonly account?: {
    readonly repository: AccountRepository
    readonly simulatorPresets?: SimulatorPresetRepository
    readonly discord: DiscordOAuth
    readonly webOrigin: string
    readonly now?: () => Date
  }
  readonly adventureVerification?: {
    readonly repository: AdventureVerificationRepository
    readonly fetchEquipment: FetchVerificationEquipment
    readonly randomIndex?: (length: number) => number
    readonly now?: () => Date
  }
  readonly search: {
    readonly searchCharacters: SearchCharacters
    readonly candidateStore?: CharacterCandidateCacheStore
    readonly readAdventureNames?: CharacterSearchRepository['readAdventureNames']
    readonly readCharacterScores?: CharacterSearchRepository['readCharacterScores']
    readonly searchStoredCharacters?: CharacterSearchRepository['searchCharacters']
  }
  readonly details: Omit<
    CharacterDetailDependencies,
    | 'calculateScore'
    | 'onDetailViewed'
    | 'publishCharacterFetched'
    | 'readStoredDetail'
    | 'readStoredPayloads'
    | 'readFreshStoredPayloads'
  >
  readonly timelineRequests?: TimelineSyncRequestRepository
  readonly stopNeople?: () => void
  readonly closeNeople?: () => Promise<void>
  readonly closeDatabase?: () => Promise<void>
  readonly readMaintenance?: MaintenanceStore['read']
  readonly checkReady?: () => Promise<void>
  readonly reactivateCharacter?: (identity: CharacterIdentity) => Promise<boolean>
  readonly adventureNameChecks?: AdventureNameChecks
  readonly recordCharacterBasic?: CharacterBasicRepository['recordBasic']
  readonly recordCharacterSkillStyle?: CharacterBasicRepository['recordSkillStyle']
  readonly recordCharacterScore?: CharacterBasicRepository['recordScore']
  readonly recordCharacterSetupWarnings?: CharacterBasicRepository['recordSetupWarnings']
  readonly recordCharacterHistory?: CharacterBasicRepository['recordHistory']
  readonly recordCharacterSets?: CharacterBasicRepository['recordSets']
  readonly epicSoulRecovery?: EpicSoulRecoveryDependencies
  readonly characterHistory?: CharacterHistoryRepository
  readonly adventureGuild?: AdventureGuildRepository
  readonly adventureSettings?: AdventureSettingsRepository
  readonly sitePosts?: PublicSitePosts
  readonly rankingStats?: RankingStatsRepository
  readonly worldBossRankings?: WorldBossRankingsRepository
  readonly labItems?: LabItemRepository
  readonly createLabPrices?: (reportSaveFailure: () => void) => AuctionPriceService
  readonly fetchLabItemSale?: FetchLastAuctionSale
  readonly labIconCacheScope?: 'dev'
  readonly findGameItem?: FindGameItem
  readonly clearStats?: ClearStatsRepository
  readonly todayGrade: { readonly fetchShopGrade: FetchShopGrade }
  readonly soulPrices?: { readonly fetchLowestListing: FetchLowestListing }
  readonly amplifyPrices?: { readonly fetchLowestListing: FetchLowestListing }
  readonly conversionPrices?: { readonly fetchLowestListing: FetchLowestListing }
  readonly readRecipeVisibility?: ReadRecipeVisibility
  readonly packagePrices?: PackagePriceDependencies
  readonly fetchAvatarPrices?: FetchAvatarPrices
  readonly professionPrices?: ProfessionPriceDependencies
  readonly fetchCharacterImage?: FetchCharacterImage
  readonly skillRates?: {
    readonly fetchSkillDetail: FetchSkillDetail
    readonly module?: SkillRatesModule
    readonly moduleDirectory?: string | null
  }
  /** 스킬 계산 모듈 대신 주는 마법부여 카드 명성 표다. */
  readonly enchantCards?: readonly EnchantCardRow[]
  readonly buildInfoPath?: string
  readonly scoreLibraryPath?: string | null
  readonly spawnScoreWorker?: ScoreEngineOptions['spawn']
}

type CharacterFetchedSubscriber = (event: CharacterFetched) => void

// 상세 응답을 만들지 않는 조회는 Neople 단계 시간을 접근 로그에 남기지 않는다.
const unrecordedTimings: NeopleStageTimings = {
  record: () => undefined,
  markShared: () => undefined
}

const noGameItem: FindGameItem = async () => null

// 경매장 조회를 넘기지 않은 실행에서는 Neople을 부를 수 없으므로 조회할 수 없음으로 답한다.
const noLowestListing: FetchLowestListing = async () => {
  throw new SoulPriceFailure('unavailable')
}

const noAmplifyListing: FetchLowestListing = async () => {
  throw new AmplifyPriceFailure('unavailable')
}

const noConversionListing: FetchLowestListing = async () => {
  throw new ConversionPriceFailure('unavailable')
}

const noSkillDetail: FetchSkillDetail = async () => {
  throw new Error('Skill detail lookup is not configured')
}

function createTimelineSync(repository: TimelineSyncRequestRepository, reportCode: ReportCode) {
  const requests = new TimelineSyncRequestService(repository, {
    now: () => new Date()
  })

  const requestInBackground = (characters: readonly TimelineCharacter[]) => {
    requests.request(characters).catch(() => {
      reportCode('TIMELINE_SYNC_REQUEST_FAILED')
    })
  }

  return { requests, requestInBackground }
}

type TimelineSync = ReturnType<typeof createTimelineSync>

export type ApiServices = Awaited<ReturnType<typeof createApiServices>>['services']

function createAdventureGuild(
  repository: AdventureGuildRepository | undefined,
  timelineSync: TimelineSync | undefined
): AdventureGuildService {
  return new AdventureGuildService(
    repository ?? emptyAdventureGuildRepository,
    (repository !== undefined ? timelineSync?.requests : undefined) ?? noSeasonBackfill
  )
}

async function runCloseSteps(steps: readonly (() => unknown)[]): Promise<void> {
  const failures: unknown[] = []
  for (const step of steps) {
    try {
      await step()
    } catch (error) {
      failures.push(error)
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, 'API services failed to close')
  }
}

export async function createApiServices(options: ApiServicesOptions, reportCode: ReportCode) {
  const { account, adventureVerification, timelineRequests, recordCharacterBasic } = options
  const accountLogin =
    account !== undefined
      ? {
          service: new AccountService(
            account.repository,
            account.discord,
            accountTokens,
            account.now
          ),
          simulatorPresets:
            account.simulatorPresets && createSimulatorPresetService(account.simulatorPresets),
          webOrigin: account.webOrigin
        }
      : undefined
  const adventureVerificationService =
    adventureVerification !== undefined
      ? new AdventureVerificationService(
          adventureVerification.repository,
          adventureVerification.fetchEquipment,
          randomUUID,
          adventureVerification.randomIndex ?? randomInt
        )
      : undefined
  const verificationClock = adventureVerification?.now
  const buildInfo = await readApiBuildInfo(options.buildInfoPath)
  const moduleDirectory = options.skillRates?.moduleDirectory ?? null
  const skillCodes = new SkillCodeService(await loadSkillCodeDecoder(moduleDirectory), reportCode)
  const skillRatesModule =
    options.skillRates?.module ?? (await loadSkillRatesModule(moduleDirectory, reportCode))
  const enchantCards = indexEnchantCards(
    options.enchantCards ?? (await loadEnchantCardRows(moduleDirectory, reportCode))
  )
  // worker는 listen을 기다리지 않고 준비 계산을 시작하며, dispatcher는 계산을 하나씩만 worker에 보낸다.
  const engine = createScoreEngine({
    path: options.scoreLibraryPath ?? null,
    report: reportCode,
    spawn: options.spawnScoreWorker
  })
  const timelineSync = timelineRequests && createTimelineSync(timelineRequests, reportCode)

  const subscribers: CharacterFetchedSubscriber[] = []
  if (timelineSync !== undefined) {
    subscribers.push(({ serverId, characterId }) => {
      timelineSync.requestInBackground([{ serverId, characterId }])
    })
  }

  // 스킬 스타일, 점수, 이력, 세트 기록 함수를 주지 않은 app은 그 기록을 하지 않는다.
  const characterBasic =
    recordCharacterBasic &&
    new CharacterBasicService(
      {
        recordBasic: recordCharacterBasic,
        recordSetupWarnings: options.recordCharacterSetupWarnings ?? (async () => undefined),
        recordSkillStyle: options.recordCharacterSkillStyle ?? (async () => undefined),
        recordScore: options.recordCharacterScore ?? (async () => undefined),
        recordHistory: options.recordCharacterHistory ?? (async () => undefined),
        recordSets: options.recordCharacterSets ?? (async () => undefined)
      },
      {
        calculateScore: engine.calculate,
        parseBasic: parseCharacterBasic,
        parseSkillStyle: parseCharacterSkillStyle,
        parseSets: parseCharacterSets,
        reportFailure: reportCode
      }
    )
  if (characterBasic !== undefined) {
    subscribers.push((event) => characterBasic.record(event))
  }

  const {
    searchCharacters,
    candidateStore,
    readAdventureNames,
    readCharacterScores,
    searchStoredCharacters
  } = options.search
  const searchRepository: CharacterSearchRepository = {
    readAdventureNames: readAdventureNames ?? emptyCharacterSearchRepository.readAdventureNames,
    readCharacterScores: readCharacterScores ?? emptyCharacterSearchRepository.readCharacterScores,
    searchCharacters: searchStoredCharacters ?? emptyCharacterSearchRepository.searchCharacters
  }
  const search = new CharacterSearchService(
    searchRepository,
    searchCharacters,
    neopleCharacterImageUrl,
    candidateStore
  )
  const characterHistory = new CharacterHistoryService(
    options.characterHistory ?? emptyCharacterHistoryRepository,
    options.details.catalog
  )
  const rankingStats = new RankingStatsService(options.rankingStats ?? emptyRankingStatsRepository)
  const details = new CharacterDetailService({
    ...options.details,
    onDetailViewed: async (identity) => {
      try {
        if (await options.reactivateCharacter?.(identity)) {
          rankingStats.invalidateCounts()
        }
      } catch {
        reportCode('CHARACTER_REACTIVATION_FAILED')
      }
    },
    readStoredDetail: (identity, signal) => characterHistory.readLatestSnapshot(identity, signal),
    readStoredPayloads: (identity) => characterHistory.readLatestPayloads(identity),
    readFreshStoredPayloads: (identity) => characterHistory.readFreshStoredPayloads(identity),
    calculateScore: engine.calculate,
    publishCharacterFetched: (
      { serverId, characterId },
      payloads,
      fetchedAt,
      observation,
      adventureObservedAt
    ) => {
      const event = new CharacterFetched(
        serverId,
        characterId,
        payloads,
        fetchedAt,
        observation,
        adventureObservedAt
      )
      for (const notify of subscribers) {
        try {
          notify(event)
        } catch {
          // 구독 함수의 실패가 상세 조회 응답을 바꾸지 않게 버린다.
        }
      }
    }
  })
  const nameChecks =
    options.adventureNameChecks &&
    startAdventureNameChecks(
      options.adventureNameChecks,
      (identity, signal) => details.recentBasic(identity, signal),
      () => reportCode('ADVENTURE_NAME_CHECK_FAILED')
    )
  const labPrices = options.createLabPrices?.(() => reportCode('LAB_AUCTION_PRICE_SAVE_FAILED'))
  const labItems = new LabItemService(
    options.labItems ?? emptyLabItemRepository,
    (itemIds, signal) => options.details.catalog.load(itemIds, signal),
    options.findGameItem ?? noGameItem,
    options.labIconCacheScope,
    labPrices,
    options.fetchLabItemSale
  )
  const equipmentSimulation = new EquipmentSimulationService(
    (identity, signal) => details.scoreSource(identity, signal, unrecordedTimings),
    async (identity, refresh, signal) => {
      if (!refresh) {
        return details.storedScoreSource(identity, signal)
      }

      if (characterBasic === undefined || options.recordCharacterHistory === undefined) {
        return null
      }

      const source = await details.refreshScoreSource(identity, signal, unrecordedTimings)
      await characterBasic.recordRefreshedHistory(source, signal)

      return source
    },
    (itemIds, signal) => options.details.catalog.load(itemIds, signal),
    engine.calculate,
    async (signal) => (await labItems.enchantOptions(signal)).slots,
    async () => (await labItems.slotItemOptions()).slotItems,
    (identity, sections) => characterHistory.readSections(identity, sections),
    () => labItems.simulatorCatalogItems(),
    enchantCards
  )
  const skillRates = new SkillRatesService(
    (identity, signal) => details.scoreSource(identity, signal, unrecordedTimings),
    (source, request, signal) => equipmentSimulation.simulationInput(source, request, signal),
    (worn, built, signal) => equipmentSimulation.bossStats(worn, built, signal),
    (itemIds, signal) => options.details.catalog.load(itemIds, signal),
    new SkillDetailCache(options.skillRates?.fetchSkillDetail ?? noSkillDetail),
    skillRatesModule
  )
  const epicSoulRecovery = new EpicSoulRecoveryService(
    options.epicSoulRecovery ?? {
      read: async () => null,
      save: async () => undefined,
      fetch: async () => {
        throw new Error('Equipment storage is not configured')
      }
    }
  )
  const itemDetail = new ItemDetailService(options.details.catalog)
  const todayGrade = new TodayGradeService(options.todayGrade.fetchShopGrade)
  const soulPrices = new SoulPriceService(options.soulPrices?.fetchLowestListing ?? noLowestListing)
  const amplifyPrices = new AmplifyPriceService(
    options.amplifyPrices?.fetchLowestListing ?? noAmplifyListing
  )
  const conversionPrices = new ConversionPriceService(
    options.conversionPrices?.fetchLowestListing ?? noConversionListing
  )
  const packagePrices =
    options.packagePrices &&
    new PackagePricesService(options.packagePrices, options.sitePosts?.hasPublishedAnalysis)
  const avatarPrices =
    options.fetchAvatarPrices &&
    new AvatarPricesService(
      (identity, signal) => details.avatarSource(identity, signal),
      options.details.catalog,
      options.fetchAvatarPrices
    )
  const professions = new ProfessionsService(
    options.readRecipeVisibility,
    options.professionPrices ?? {
      fetchCatalog: async () => null,
      fetchLowestListing: noLowestListing
    }
  )
  const characterImage = new CharacterImageService(
    options.fetchCharacterImage ?? createNeopleCharacterImage()
  )
  const adventureGuild = createAdventureGuild(options.adventureGuild, timelineSync)
  const setupWarningRefresh =
    options.adventureSettings !== undefined && options.recordCharacterSetupWarnings !== undefined
      ? new AdventureSetupWarningRefresh({
          loadWarningSource: (identity, signal) => details.warningSource(identity, signal),
          mainStat: engine.mainStat,
          calculateScore: engine.calculate,
          recordSetupWarnings: options.recordCharacterSetupWarnings,
          saveEquipment: options.epicSoulRecovery?.save,
          recordAdventureName: options.adventureNameChecks?.record,
          reportFailure: reportCode
        })
      : undefined
  const worldBossRankings = new WorldBossRankingsService(
    options.worldBossRankings ?? emptyWorldBossRankingsRepository
  )
  const clearStats = new ClearStatsService(options.clearStats ?? emptyClearStatsRepository, () =>
    reportCode('CLEAR_STATS_REFRESH_FAILED')
  )

  const onRemovalChanged = () => {
    rankingStats.invalidateCounts()
    clearStats.invalidate()
  }

  const adventureSettings =
    options.adventureSettings !== undefined
      ? new AdventureSettingsService(
          options.adventureSettings,
          onRemovalChanged,
          setupWarningRefresh
        )
      : undefined

  return {
    services: {
      accountLogin,
      adventureVerificationService,
      verificationClock,
      buildInfo,
      checkReady: options.checkReady,
      readMaintenance: options.readMaintenance,
      search,
      details,
      equipmentSimulation,
      skillCodes,
      skillRates,
      epicSoulRecovery,
      characterHistory,
      characterImage,
      adventureGuild,
      adventureSettings,
      sitePosts: options.sitePosts,
      rankingStats,
      worldBossRankings,
      clearStats,
      itemDetail,
      todayGrade,
      soulPrices,
      amplifyPrices,
      conversionPrices,
      packagePrices,
      avatarPrices,
      professions,
      labItems
    },
    refreshClearStats: () => clearStats.refresh(),
    /** 한 단계가 실패해도 나머지 단계를 실행하고, 실패를 모아 던진다. */
    close(closeServer: () => Promise<void>): Promise<void> {
      return runCloseSteps([
        // server는 열린 요청이 끝나야 닫히므로, 진행 중인 요청을 먼저 취소한다.
        () => options.stopNeople?.(),
        () => search.close(),
        // 시뮬레이션은 진행 중인 계산을 끊지 않고 기다리므로, 그 계산이 쓰는 점수 worker보다 먼저 닫는다.
        () => equipmentSimulation.close(),
        () => epicSoulRecovery.close(),
        () => setupWarningRefresh?.close(),
        () => nameChecks?.close(),
        () => details.close(),
        () => todayGrade.close(),
        () => clearStats.close(),
        closeServer,
        () => labItems.close(),
        () => labPrices?.close(),
        () => options.closeNeople?.(),
        // worker를 멈추면 기다리던 계산이 점수 없이 끝나므로, 상세 조회가 진행 중인 요청을 취소한 뒤에 멈춘다.
        () => engine.close(),
        () => options.closeDatabase?.()
      ])
    }
  }
}
