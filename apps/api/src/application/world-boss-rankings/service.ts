import type {
  WorldBossRankingJob,
  WorldBossRankingsResponse
} from '@dfragon/lib/world-boss-rankings'
import type { WorldBossRankingsRepository } from './repository.js'

export const emptyWorldBossRankingsRepository: WorldBossRankingsRepository = {
  read: async () => ({ weekStart: null, entries: [] })
}

export class WorldBossRankingsService {
  constructor(private readonly repository: WorldBossRankingsRepository) {}

  async rankings(job?: WorldBossRankingJob): Promise<WorldBossRankingsResponse> {
    const { weekStart, entries } = await this.repository.read(job)

    const rankings = entries.map((entry) => {
      const score = Number(entry.score)

      if (!Number.isSafeInteger(score)) {
        throw new TypeError('월드보스 랭킹 점수가 안전한 정수 범위를 벗어났습니다.')
      }

      return { ...entry, score }
    })

    return { weekStart, entries: rankings }
  }
}
