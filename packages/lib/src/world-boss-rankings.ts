import { z } from 'zod'

export const WORLD_BOSS_RANKINGS_LIMIT = 10

const characterIdPattern = /^[0-9a-f]{32}$/i
const jobName = z.string().refine((name) => name.trim().length > 0)

export const worldBossRankingJobSchema = z.object({
  jobName,
  jobGrowName: jobName
})

const worldBossRankingEntrySchema = worldBossRankingJobSchema.extend({
  rank: z.int().positive(),
  score: z.int(),
  serverId: z.string().min(1),
  characterId: z.string().regex(characterIdPattern).nullable(),
  characterName: z.string().min(1)
})

export const worldBossRankingsResponseSchema = z.object({
  weekStart: z.iso.date().nullable(),
  entries: z.array(worldBossRankingEntrySchema).max(WORLD_BOSS_RANKINGS_LIMIT)
})

export type WorldBossRankingJob = z.infer<typeof worldBossRankingJobSchema>
export type WorldBossRankingEntry = z.infer<typeof worldBossRankingEntrySchema>
export type WorldBossRankingsResponse = z.infer<typeof worldBossRankingsResponseSchema>
