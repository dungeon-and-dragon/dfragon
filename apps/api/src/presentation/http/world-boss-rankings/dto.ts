import { worldBossRankingJobSchema } from '@dfragon/lib/world-boss-rankings'
import { z } from 'zod'

const noJobFilter = z.object({
  jobName: z.undefined().optional(),
  jobGrowName: z.undefined().optional()
})

export const worldBossRankingsQuery = z.union([
  worldBossRankingJobSchema,
  noJobFilter.transform(() => undefined)
])
