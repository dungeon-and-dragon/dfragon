import { LRUCache } from 'lru-cache'
import type {
  EquipmentAdoptionDateQuery,
  FameRankingFilter,
  ItemAdoption,
  RankedStoredCharacter,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  PatchSkillGrow,
  SearchFilterKey,
  SetAdoption,
  SetAdoptionQuery,
  SkillLevelCap
} from '@dfragon/database'
import { SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import {
  DEFAULT_STATS_SETTINGS,
  type PublicStatsSettings,
  publicStatsSettingsSchema
} from '@dfragon/lib/stats-settings'
import { NO_PATCH_SKILL_VISIBILITY, type PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import { FAME_RANKING_PAGE_SIZE } from '#domain/ranking-stats/index.js'
import type { RankingStatsRepository } from './repository.js'

const emptyItemAdoption: ItemAdoption = {
  computedAt: null,
  sampleSize: 0,
  slots: [],
  oathUpgrades: []
}

const emptySetAdoption: SetAdoption = {
  computedAt: null,
  sampleSize: 0,
  equipmentSets: [],
  oathSets: [],
  combos: []
}

export type AdoptionStatsQuery = SetAdoptionQuery | EquipmentAdoptionDateQuery

export type FameRankingPage = {
  characters: RankedStoredCharacter[]
  pageCount: number
}

// 운영 476만 명을 필터 없이 세는 데 DB에서 1.07초, API 응답으로는 3초 안팎이 걸려(2026-12-06) 필터마다 기억한다.
// 순위는 수집 job이 바꾸므로 늦은 페이지 수는 목록에 영향이 작아, TTL이 지나면 기억한 수로 먼저 답하고 뒤에서 다시 센다.
const FAME_RANKING_COUNT_TTL_MS = 5 * 60 * 1000
const FAME_RANKING_COUNT_MAX_FILTERS = 1_000
// 필터 없는 랭킹은 점수 정렬도 수만 페이지라 화면이 보여 주는 앞 페이지 번호가 수의 변화와 무관하므로 프로세스마다 한 번만 센다.
const WHOLE_RANKING_COUNT_TTL_MS = 0

function isWholeRanking({ sort: _sort, ...narrowing }: FameRankingFilter): boolean {
  return Object.values(narrowing).every((value) => value === undefined)
}

function pageCountOf(total: number | undefined): number {
  return Math.ceil((total ?? 0) / FAME_RANKING_PAGE_SIZE)
}

export class RankingStatsService {
  private readonly counts: LRUCache<string, number, FameRankingFilter>

  constructor(
    private readonly repository: RankingStatsRepository,
    countTtlMs = FAME_RANKING_COUNT_TTL_MS
  ) {
    this.counts = new LRUCache({
      max: FAME_RANKING_COUNT_MAX_FILTERS,
      ttl: countTtlMs,
      allowStale: true,
      // 캐릭터 제거로 캐시를 비워도 이미 개수를 기다리는 요청은 끝까지 답한다.
      ignoreFetchAbort: true,
      // 다시 세다 실패해도 기억한 수로 계속 답하고, 다음 요청이 다시 센다.
      noDeleteOnFetchRejection: true,
      fetchMethod: async (_key, _stale, { context, options }) => {
        const total = await this.repository.countFameRanking(context)

        // 0명을 계속 기억하면 수집이나 점수 계산으로 캐릭터가 생겨도 빈 목록이 남으므로 TTL을 둔다.
        if (total > 0 && isWholeRanking(context)) {
          options.ttl = WHOLE_RANKING_COUNT_TTL_MS
        }

        return total
      }
    })
  }

  invalidateCounts(): void {
    this.counts.clear()
  }

  // 마지막 페이지 뒤의 OFFSET은 목록 전체를 훑으므로 세어 둔 수를 넘으면 읽지 않는다.
  async fameRanking(filter: FameRankingFilter, page: number): Promise<FameRankingPage> {
    const key = JSON.stringify(filter)
    const status: LRUCache.Status<string, number> = {}
    const remembered = pageCountOf(await this.counts.fetch(key, { context: filter, status }))
    // 기억한 수가 낡았으면 그 뒤에 생긴 페이지를 빈 목록으로 답하지 않게, 넘는 페이지만 다시 센 수를 기다린다.
    const pageCount =
      page > remembered && status.returnedStale === true
        ? pageCountOf(await this.counts.fetch(key, { context: filter, allowStale: false }))
        : remembered

    if (page > pageCount) {
      return { characters: [], pageCount }
    }

    const offset = (page - 1) * FAME_RANKING_PAGE_SIZE
    const characters = await this.repository.readFameRanking(filter, FAME_RANKING_PAGE_SIZE, offset)

    return { characters, pageCount }
  }

  async statsSettings(): Promise<PublicStatsSettings> {
    return publicStatsSettingsSchema.parse(await this.repository.readStatsSetting())
  }

  async skillStats({
    snapshotDate,
    ...job
  }: JobSkillAdoptionQuery & { snapshotDate?: string }): Promise<{
    snapshot: JobSkillAdoptionSnapshot | null
    topCount: number
  }> {
    if (snapshotDate !== undefined) {
      const snapshot = await this.repository.readSkillAdoptionDateSnapshot({ ...job, snapshotDate })

      return { snapshot, topCount: SKILL_STYLE_SAMPLE_TOP_COUNT }
    }

    const [snapshot, settings] = await Promise.all([
      this.repository.readJobSkillAdoptionSnapshot(job),
      this.repository.readStatsSetting()
    ])

    return { snapshot, topCount: settings.skillTopCount }
  }

  setStats(query: AdoptionStatsQuery): Promise<SetAdoption> {
    if ('snapshotDate' in query) {
      return this.repository.readSetAdoptionDateSnapshot(query)
    }

    return this.repository.readSetAdoption(query)
  }

  shownSearchFilters(): Promise<SearchFilterKey[]> {
    return this.repository.readShownSearchFilters()
  }

  itemStats(query: AdoptionStatsQuery): Promise<ItemAdoption> {
    if ('snapshotDate' in query) {
      return this.repository.readItemAdoptionDateSnapshot(query)
    }

    return this.repository.readItemAdoption(query)
  }

  patchSkillVisibility(grow: PatchSkillGrow): Promise<PatchSkillVisibility> {
    return this.repository.readPatchSkillVisibility(grow)
  }

  skillLevelCaps(grow: PatchSkillGrow): Promise<SkillLevelCap[]> {
    return this.repository.readSkillLevelCaps(grow)
  }
}

export const emptyRankingStatsRepository: RankingStatsRepository = {
  readStatsSetting: async () => ({ ...DEFAULT_STATS_SETTINGS, updatedAt: null }),
  readFameRanking: async () => [],
  countFameRanking: async () => 0,
  readJobSkillAdoptionSnapshot: async () => null,
  readSkillAdoptionDateSnapshot: async () => null,
  readSetAdoption: async () => emptySetAdoption,
  readShownSearchFilters: async () => [],
  readItemAdoption: async () => emptyItemAdoption,
  readSetAdoptionDateSnapshot: async () => emptySetAdoption,
  readItemAdoptionDateSnapshot: async () => emptyItemAdoption,
  readPatchSkillVisibility: async () => NO_PATCH_SKILL_VISIBILITY,
  readSkillLevelCaps: async () => []
}
