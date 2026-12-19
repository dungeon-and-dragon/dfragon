import type { TimelineCharacter } from '@dfragon/database'
import type { NeopleStageTimings } from '@dfragon/server-core/application/character-detail/index.js'
import type { ReportCode } from '@dfragon/http-server'
import { neopleCharacterImageUrl } from '@dfragon/neople'
import type { AdventureGuildRepository } from '#application/adventure-guild/repository.js'
import {
  AdventureGuildService,
  emptyAdventureGuildRepository,
  noSeasonBackfill
} from '#application/adventure-guild/index.js'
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
import type { CharacterSearchRepository } from '#application/character-search/repository.js'
import {
  CharacterSearchService,
  emptyCharacterSearchRepository
} from '#application/character-search/index.js'
import {
  type RequestTimelineSync,
  TimelineSyncRequestService
} from '#application/character-timeline/index.js'
import type { TimelineSyncRequestRepository } from '#application/character-timeline/repository.js'
import type { ClearStatsRepository } from '@dfragon/server-core/application/content-clears/repository.js'
import { ClearStatsService, emptyClearStatsRepository } from '#application/content-clears/index.js'
import type { LabItemRepository } from '#application/lab-items/repository.js'
import { LabItemService, emptyLabItemRepository } from '#application/lab-items/index.js'
import type { FindGameItem } from '#application/lab-items/ports.js'
import type { RankingStatsRepository } from '#application/ranking-stats/repository.js'
import {
  RankingStatsService,
  emptyRankingStatsRepository
} from '#application/ranking-stats/index.js'
import { ConversionPriceService } from '#application/conversion-prices/index.js'
import type { FetchSkillDetail, SkillRatesModule } from '#application/skill-rates/ports.js'
import { SkillDetailCache, SkillRatesService } from '#application/skill-rates/index.js'
import type { FetchLowestListing } from '#application/soul-prices/ports.js'
import { SoulPriceService } from '#application/soul-prices/index.js'
import type { FetchShopGrade } from '#application/today-grade/ports.js'
import { TodayGradeService } from '#application/today-grade/index.js'
import { CharacterFetched } from '#domain/character-events.js'
import { type EnchantCardRow, indexEnchantCards } from '#domain/equipment-simulation/index.js'
import { ConversionPriceFailure } from '#domain/conversion-prices/index.js'
import { SoulPriceFailure } from '#domain/soul-prices/index.js'
import { readApiBuildInfo } from '#infrastructure/build-info.js'
import {
  parseCharacterBasic,
  parseCharacterSets,
  parseCharacterSkillStyle
} from '@dfragon/server-core/infrastructure/neople/index.js'
import { createNeopleCharacterImage } from '#infrastructure/neople/index.js'
import { loadEnchantCardRows, loadSkillRatesModule } from '#infrastructure/skill-rates/index.js'
import {
  type ScoreEngineOptions,
  createScoreEngine
} from '@dfragon/server-core/infrastructure/score/index.js'

export interface TimelineSyncOptions {
  // 동기화는 캐릭터 목록 worker가 하고, API는 요청 테이블에 넣는다(ADR 0091).
  readonly requests: TimelineSyncRequestRepository
  readonly close: () => Promise<void>
}

export interface ApiServicesOptions {
  readonly search: {
    readonly searchCharacters: SearchCharacters
    readonly readAdventureNames?: CharacterSearchRepository['readAdventureNames']
    readonly readCharacterScores?: CharacterSearchRepository['readCharacterScores']
    readonly searchStoredCharacters?: CharacterSearchRepository['searchCharacters']
  }
  readonly details: Omit<
    CharacterDetailDependencies,
    | 'calculateScore'
    | 'publishCharacterFetched'
    | 'readStoredDetail'
    | 'readStoredPayloads'
    | 'readFreshStoredPayloads'
  >
  readonly timeline?: TimelineSyncOptions
  readonly recordCharacterBasic?: CharacterBasicRepository['recordBasic']
  readonly recordCharacterSkillStyle?: CharacterBasicRepository['recordSkillStyle']
  readonly recordCharacterScore?: CharacterBasicRepository['recordScore']
  readonly recordCharacterSetupWarnings?: CharacterBasicRepository['recordSetupWarnings']
  readonly recordCharacterHistory?: CharacterBasicRepository['recordHistory']
  readonly recordCharacterSets?: CharacterBasicRepository['recordSets']
  readonly epicSoulRecovery?: EpicSoulRecoveryDependencies
  readonly characterHistory?: CharacterHistoryRepository
  readonly adventureGuild?: AdventureGuildRepository
  readonly rankingStats?: RankingStatsRepository
  readonly labItems?: LabItemRepository
  readonly findGameItem?: FindGameItem
  readonly clearStats?: ClearStatsRepository
  readonly todayGrade: { readonly fetchShopGrade: FetchShopGrade }
  readonly soulPrices?: { readonly fetchLowestListing: FetchLowestListing }
  readonly conversionPrices?: { readonly fetchLowestListing: FetchLowestListing }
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

// 시뮬레이션은 상세 조회의 Neople 단계 시간을 접근 로그에 남기지 않는다.
const unrecordedTimings: NeopleStageTimings = {
  record: () => undefined,
  markShared: () => undefined
}

const noGameItem: FindGameItem = async () => null

// 경매장 조회를 넘기지 않은 실행에서는 Neople을 부를 수 없으므로 조회할 수 없음으로 답한다.
const noLowestListing: FetchLowestListing = async () => {
  throw new SoulPriceFailure('unavailable')
}

const noConversionListing: FetchLowestListing = async () => {
  throw new ConversionPriceFailure('unavailable')
}

const noSkillDetail: FetchSkillDetail = async () => {
  throw new Error('Skill detail lookup is not configured')
}

function createTimelineSync(timeline: TimelineSyncOptions, reportCode: ReportCode) {
  const requests = new TimelineSyncRequestService(timeline.requests, {
    now: () => new Date()
  })

  const requestInBackground = (
    characters: readonly TimelineCharacter[],
    enhancementBackfill: boolean
  ) => {
    requests.request(characters, { enhancementBackfill }).catch(() => {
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
  if (repository === undefined) {
    return new AdventureGuildService(
      emptyAdventureGuildRepository,
      async () => undefined,
      noSeasonBackfill
    )
  }

  // 요청 테이블은 DB 설정이 있을 때만 있어, 테스트처럼 모험단 읽기만 준 앱은 동기화를 요청하지 않는다.
  const requestTimelineSync: RequestTimelineSync =
    timelineSync !== undefined
      ? (characters) => timelineSync.requests.request(characters, { enhancementBackfill: false })
      : async () => undefined
  const seasonBackfill = timelineSync?.requests ?? noSeasonBackfill

  return new AdventureGuildService(repository, requestTimelineSync, seasonBackfill)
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
  const { timeline, recordCharacterBasic } = options
  const buildInfo = await readApiBuildInfo(options.buildInfoPath)
  const skillRatesModule =
    options.skillRates?.module ??
    (await loadSkillRatesModule(options.skillRates?.moduleDirectory ?? null, reportCode))
  const enchantCards = indexEnchantCards(
    options.enchantCards ??
      (await loadEnchantCardRows(options.skillRates?.moduleDirectory ?? null, reportCode))
  )
  // worker는 listen을 기다리지 않고 준비 계산을 시작하며, dispatcher는 계산을 하나씩만 worker에 보낸다.
  const engine = createScoreEngine({
    path: options.scoreLibraryPath ?? null,
    report: reportCode,
    spawn: options.spawnScoreWorker
  })
  const timelineSync = timeline && createTimelineSync(timeline, reportCode)

  // DB 설정이 없으면 구독 함수가 없어, 상세 조회가 캐릭터를 받아도 동기화와 기록을 하지 않는다.
  const subscribers: CharacterFetchedSubscriber[] = []
  if (timelineSync !== undefined) {
    subscribers.push(({ serverId, characterId }) => {
      timelineSync.requestInBackground([{ serverId, characterId }], true)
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

  const { searchCharacters, readAdventureNames, readCharacterScores, searchStoredCharacters } =
    options.search
  const searchRepository: CharacterSearchRepository = {
    readAdventureNames: readAdventureNames ?? emptyCharacterSearchRepository.readAdventureNames,
    readCharacterScores: readCharacterScores ?? emptyCharacterSearchRepository.readCharacterScores,
    searchCharacters: searchStoredCharacters ?? emptyCharacterSearchRepository.searchCharacters
  }
  const search = new CharacterSearchService(
    searchRepository,
    searchCharacters,
    neopleCharacterImageUrl
  )
  const characterHistory = new CharacterHistoryService(
    options.characterHistory ?? emptyCharacterHistoryRepository,
    options.details.catalog
  )
  const details = new CharacterDetailService({
    ...options.details,
    readStoredDetail: (identity, signal) => characterHistory.readLatestSnapshot(identity, signal),
    readStoredPayloads: (identity) => characterHistory.readLatestPayloads(identity),
    readFreshStoredPayloads: (identity) => characterHistory.readFreshStoredPayloads(identity),
    calculateScore: engine.calculate,
    publishCharacterFetched: ({ serverId, characterId }, payloads, fetchedAt, observation) => {
      const event = new CharacterFetched(serverId, characterId, payloads, fetchedAt, observation)
      for (const notify of subscribers) {
        try {
          notify(event)
        } catch {
          // 구독 함수의 실패가 상세 조회 응답을 바꾸지 않게 버린다.
        }
      }
    }
  })
  const labItems = new LabItemService(
    options.labItems ?? emptyLabItemRepository,
    (itemIds, signal) => options.details.catalog.load(itemIds, signal),
    options.findGameItem ?? noGameItem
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
  const conversionPrices = new ConversionPriceService(
    options.conversionPrices?.fetchLowestListing ?? noConversionListing
  )
  const characterImage = new CharacterImageService(
    options.fetchCharacterImage ?? createNeopleCharacterImage()
  )
  const adventureGuild = createAdventureGuild(options.adventureGuild, timelineSync)
  const rankingStats = new RankingStatsService(options.rankingStats ?? emptyRankingStatsRepository)
  const clearStats = new ClearStatsService(options.clearStats ?? emptyClearStatsRepository, () =>
    reportCode('CLEAR_STATS_REFRESH_FAILED')
  )

  return {
    services: {
      buildInfo,
      search,
      details,
      equipmentSimulation,
      skillRates,
      epicSoulRecovery,
      characterHistory,
      characterImage,
      adventureGuild,
      rankingStats,
      clearStats,
      itemDetail,
      todayGrade,
      soulPrices,
      conversionPrices,
      labItems
    },
    refreshClearStats: () => clearStats.refresh(),
    /** 한 단계가 실패해도 나머지 단계를 실행하고, 실패를 모아 던진다. */
    close(closeServer: () => Promise<void>): Promise<void> {
      return runCloseSteps([
        // server는 열린 요청이 끝나야 닫히므로, 진행 중인 요청을 먼저 취소한다.
        () => search.close(),
        // 시뮬레이션은 진행 중인 계산을 끊지 않고 기다리므로, 그 계산이 쓰는 점수 worker보다 먼저 닫는다.
        () => equipmentSimulation.close(),
        () => epicSoulRecovery.close(),
        () => details.close(),
        () => todayGrade.close(),
        () => clearStats.close(),
        closeServer,
        // worker를 멈추면 기다리던 계산이 점수 없이 끝나므로, 상세 조회가 진행 중인 요청을 취소한 뒤에 멈춘다.
        () => engine.close(),
        () => timeline?.close()
      ])
    }
  }
}
