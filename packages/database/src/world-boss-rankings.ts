import {
  WORLD_BOSS_RANKINGS_LIMIT,
  type WorldBossRankingEntry,
  type WorldBossRankingJob
} from '@dfragon/lib/world-boss-rankings'
import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'

type StoredWorldBossRanking = Omit<WorldBossRankingEntry, 'score'> & { score: bigint }

export type StoredWorldBossRankings = {
  weekStart: string | null
  entries: StoredWorldBossRanking[]
}

export function readWorldBossRankings(
  client: DatabaseClient,
  job?: WorldBossRankingJob
): Promise<StoredWorldBossRankings> {
  const jobFilter = job
    ? Prisma.sql`AND job_name = ${job.jobName} AND job_grow_name = ${job.jobGrowName}`
    : Prisma.empty
  const rankingOrder = job
    ? Prisma.sql`rank`
    : Prisma.sql`score DESC, rank, job_name, job_grow_name, server_id, character_name`

  return client.$transaction(
    async (transaction) => {
      const { worldBossRanking } = transaction
      const latest = await worldBossRanking.findFirst({
        orderBy: { weekStart: 'desc' },
        select: { weekStart: true }
      })

      if (latest === null) {
        return { weekStart: null, entries: [] }
      }

      const { weekStart } = latest
      const weekStartDate = weekStart.toISOString().slice(0, 10)
      const entries = await transaction.$queryRaw<StoredWorldBossRanking[]>`
        SELECT
          rank,
          score,
          server_id AS "serverId",
          character_name AS "characterName",
          job_name AS "jobName",
          job_grow_name AS "jobGrowName",
          (
            SELECT CASE WHEN COUNT(*) = 1 AND MIN(character_id) ~ '^[0-9A-Fa-f]{32}$'
              THEN MIN(character_id)
            END
            FROM (
              SELECT character_id
              FROM characters
              WHERE server_id = ranking.server_id
                AND character_name = ranking.character_name
                AND job_name = ranking.job_name
              LIMIT 2
            ) AS candidates
          ) AS "characterId"
        FROM (
          SELECT rank, score, server_id, character_name, job_name, job_grow_name
          FROM world_boss_rankings
          WHERE week_start = ${weekStartDate}::date ${jobFilter}
          ORDER BY ${rankingOrder}
          LIMIT ${WORLD_BOSS_RANKINGS_LIMIT}
        ) AS ranking
        ORDER BY ${rankingOrder}`

      return { weekStart: weekStartDate, entries }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
  )
}
