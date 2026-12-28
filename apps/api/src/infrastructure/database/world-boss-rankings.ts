import { type DatabaseClient, readWorldBossRankings } from '@dfragon/database'
import type { WorldBossRankingJob } from '@dfragon/lib/world-boss-rankings'
import type { WorldBossRankingsRepository } from '#application/world-boss-rankings/repository.js'

export class DatabaseWorldBossRankingsRepository implements WorldBossRankingsRepository {
  constructor(private readonly client: DatabaseClient) {}

  read(job?: WorldBossRankingJob) {
    return readWorldBossRankings(this.client, job)
  }
}
