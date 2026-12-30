import { z } from 'zod'
import { SET_SAMPLE_TOP_COUNT } from './dnf-set-sample.js'
import { SKILL_STYLE_SAMPLE_MIN_FAME, SKILL_STYLE_SAMPLE_TOP_COUNT } from './dnf-skill-style.js'

const topCount = z.int().min(1).max(1000)

export const publicStatsSettingsSchema = z
  .object({
    skillTopCount: topCount,
    setTopCount: topCount,
    minFame: z.int32().nonnegative(),
    minSample: z.int().positive(),
    nightmareMergedRankingSize: z.int().min(1).max(100)
  })
  .refine(({ minSample, skillTopCount }) => minSample <= skillTopCount, { path: ['minSample'] })

export function isPatchStarted(startedAt: Date, now = new Date()): boolean {
  return startedAt <= now
}

export const statsSettingsSchema = publicStatsSettingsSchema
  .safeExtend({
    skillChainTopCount: z.int().min(1).max(20),
    lastPatchStartedAt: z.date().refine((date) => isPatchStarted(date))
  })
  .refine(({ skillChainTopCount, skillTopCount }) => skillChainTopCount <= skillTopCount, {
    path: ['skillChainTopCount']
  })

export type PublicStatsSettings = z.infer<typeof publicStatsSettingsSchema>
export type StatsSettings = z.infer<typeof statsSettingsSchema>

export const DEFAULT_STATS_SETTINGS: Readonly<StatsSettings> = {
  skillTopCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
  setTopCount: SET_SAMPLE_TOP_COUNT,
  minFame: SKILL_STYLE_SAMPLE_MIN_FAME,
  minSample: 20,
  skillChainTopCount: 5,
  lastPatchStartedAt: new Date('2026-12-03T05:00:00+09:00'),
  nightmareMergedRankingSize: 100
}
