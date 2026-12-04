import { LRUCache } from 'lru-cache'
import type {
  CharacterStatsSnapshot,
  EquipmentAdoptionDateQuery,
  FameRankingFilter,
  ItemAdoption,
  RankedStoredCharacter,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  PatchSkillGrow,
  SetAdoption,
  SetAdoptionQuery,
  SkillLevelCap
} from '@dfragon/database'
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

// 운영 476만 명을 세는 데 필터 없이 0.43초, 장비 점수 기준이면 0.85초가 걸려(2026-11-29) 필터마다 잠시 기억한다.
// 순위는 수집 job이 바꾸므로 몇 분 늦은 페이지 수는 목록에 영향이 작다.
const FAME_RANKING_COUNT_TTL_MS = 5 * 60 * 1000
const FAME_RANKING_COUNT_MAX_FILTERS = 1_000

export class RankingStatsService {
  private readonly counts: LRUCache<string, number, FameRankingFilter>

  constructor(private readonly repository: RankingStatsRepository) {
    this.counts = new LRUCache({
      max: FAME_RANKING_COUNT_MAX_FILTERS,
      ttl: FAME_RANKING_COUNT_TTL_MS,
      fetchMethod: (_key, _stale, { context }) => this.repository.countFameRanking(context)
    })
  }

  // 마지막 페이지 뒤의 OFFSET은 목록 전체를 훑으므로 세어 둔 수를 넘으면 읽지 않는다.
  async fameRanking(filter: FameRankingFilter, page: number): Promise<FameRankingPage> {
    const total = await this.counts.fetch(JSON.stringify(filter), { context: filter })
    const pageCount = Math.ceil((total ?? 0) / FAME_RANKING_PAGE_SIZE)

    if (page > pageCount) {
      return { characters: [], pageCount }
    }

    const offset = (page - 1) * FAME_RANKING_PAGE_SIZE
    const characters = await this.repository.readFameRanking(filter, FAME_RANKING_PAGE_SIZE, offset)

    return { characters, pageCount }
  }

  stats(): Promise<CharacterStatsSnapshot | null> {
    return this.repository.readCharacterStatsSnapshot()
  }

  skillStats({
    snapshotDate,
    ...job
  }: JobSkillAdoptionQuery & { snapshotDate?: string }): Promise<JobSkillAdoptionSnapshot | null> {
    if (snapshotDate !== undefined) {
      return this.repository.readSkillAdoptionDateSnapshot({ ...job, snapshotDate })
    }

    return this.repository.readJobSkillAdoptionSnapshot(job)
  }

  setStats(query: AdoptionStatsQuery): Promise<SetAdoption> {
    if ('snapshotDate' in query) {
      return this.repository.readSetAdoptionDateSnapshot(query)
    }

    return this.repository.readSetAdoption(query)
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
  readFameRanking: async () => [],
  countFameRanking: async () => 0,
  readCharacterStatsSnapshot: async () => null,
  readJobSkillAdoptionSnapshot: async () => null,
  readSkillAdoptionDateSnapshot: async () => null,
  readSetAdoption: async () => emptySetAdoption,
  readItemAdoption: async () => emptyItemAdoption,
  readSetAdoptionDateSnapshot: async () => emptySetAdoption,
  readItemAdoptionDateSnapshot: async () => emptyItemAdoption,
  readPatchSkillVisibility: async () => NO_PATCH_SKILL_VISIBILITY,
  readSkillLevelCaps: async () => []
}
