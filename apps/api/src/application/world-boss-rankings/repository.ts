import type { StoredWorldBossRankings } from '@dfragon/database'
import type { WorldBossRankingJob } from '@dfragon/lib/world-boss-rankings'

export interface WorldBossRankingsRepository {
  read(job?: WorldBossRankingJob): Promise<StoredWorldBossRankings>
}
