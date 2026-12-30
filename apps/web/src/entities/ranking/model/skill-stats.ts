import { formatNumber } from '@dfragon/lib/number-format'
import { DEFAULT_STATS_SETTINGS } from '@dfragon/lib/stats-settings'
import { adoptedCountOf } from '@dfragon/lib/patch-skills'
import { z } from 'zod'
import type { MaleCrusaderRole } from '#entities/character/@x/ranking'

const count = z.number().int().nonnegative()
const upgradeCounts = z.object({ name: z.string(), type1: count, type2: count })

export const skillStatsSchema = z.object({
  computedAt: z.iso.datetime().nullable(),
  minFame: z.number().int().nullable(),
  sampleSize: count,
  skills: z.array(
    z
      .object({
        name: z.string(),
        learned: count,
        levels: z.array(z.tuple([z.number().int(), z.number().int().positive()]))
      })
      .refine(
        ({ learned, levels }) =>
          levels.reduce((sum, [, levelCount]) => sum + levelCount, 0) === learned
      )
  ),
  evolutions: z.array(upgradeCounts),
  enhancements: z.array(upgradeCounts),
  chainSampleSize: count,
  chains: z.array(z.object({ skills: z.array(z.string().nullable()), count })),
  // 이 필드가 없던 API 응답도 읽도록 빈 목록으로 채운다.
  levelCaps: z
    .array(z.object({ name: z.string(), maxLevel: z.number().int().positive() }))
    .default([])
})

export type SkillStats = z.infer<typeof skillStatsSchema>
export type SkillStatsJob = Readonly<{
  jobId: string
  jobGrowId: string
  role: MaleCrusaderRole | null
}>

export const SKILL_STATS_MIN_SAMPLE = DEFAULT_STATS_SETTINGS.minSample

export function formatFewSamplesMessage(minSample = SKILL_STATS_MIN_SAMPLE): string {
  return `표본이 ${formatNumber(minSample)}명 미만입니다.`
}

type SkillLevels = SkillStats['skills'][number]['levels']

export { adoptedCountOf }

export type SkillUpgradeRates = readonly [number, number]
export type SkillEvolutionRates = Readonly<{
  names: readonly [string, string]
  rates: SkillUpgradeRates
}>

export type SkillLevelRate = Readonly<{ level: number; rate: number }>

export type SkillLevelDistribution = Readonly<{
  rates: readonly SkillLevelRate[]
  current: SkillLevelRate | null
  top: readonly SkillLevelRate[]
}>

const TOP_LEVEL_COUNT = 3

// 레벨 차트는 비율을 그대로 그리지 않고 0, 10% 이하, 20% 이하, 50% 이하, 50% 초과의 다섯 단계로 나눠
// 한 레벨에 몰린 스킬에서도 적게 찍은 레벨이 보이게 한다(저장소 소유자 요청 2026-12-04).
const LEVEL_STEP_LIMITS = [0.1, 0.2, 0.5] as const

export const SKILL_LEVEL_STEP_COUNT = LEVEL_STEP_LIMITS.length + 1

export function skillLevelStepOf(rate: number): number {
  if (rate <= 0) {
    return 0
  }

  return 1 + LEVEL_STEP_LIMITS.filter((limit) => rate > limit).length
}

export type SkillAdoption = Readonly<{
  adoption: number
  levels: SkillLevelDistribution | null
  evolution: SkillEvolutionRates | null
  enhancement: SkillUpgradeRates | null
  sampleSize: number
  computedAt: string | null
}>

export type SkillAdoptionTarget = Readonly<{
  name: string
  level: number | null
  maxLevel: number
  evolutionNames: readonly [string, string] | null
  hasEnhancement: boolean
}>

// 장비 옵션으로 마스터 레벨을 넘긴 캐릭터도 잘리지 않게 표본과 이 캐릭터의 가장 높은 레벨까지 칸을 둔다.
// 운영 화면에서 끝 레벨을 고른 스킬은 그 레벨까지만 그리되, 이 캐릭터의 레벨은 넘더라도 그린다.
function levelDistributionOf(
  levels: SkillLevels,
  sampleSize: number,
  { level, maxLevel }: Pick<SkillAdoptionTarget, 'level' | 'maxLevel'>,
  levelCap: number | null
): SkillLevelDistribution {
  const countByLevel = new Map(levels)
  const lastLevel = Math.max(maxLevel, level ?? 0, ...countByLevel.keys())
  const allRates = Array.from({ length: lastLevel }, (_, index) => {
    const barLevel = index + 1
    const rate = (countByLevel.get(barLevel) ?? 0) / sampleSize

    return { level: barLevel, rate }
  })
  const chartLastLevel = levelCap !== null ? Math.max(levelCap, level ?? 0) : lastLevel
  const rates = allRates.slice(0, chartLastLevel)
  const current = rates.find((rate) => rate.level === level) ?? null
  const top = allRates
    .filter(({ rate }) => rate > 0)
    .toSorted((left, right) => right.rate - left.rate || right.level - left.level)
    .slice(0, TOP_LEVEL_COUNT)

  return { rates, current, top }
}

function levelCapOf(stats: SkillStats, name: string): number | null {
  const cap = stats.levelCaps.find((levelCap) => levelCap.name === name)

  if (cap === undefined) {
    return null
  }

  return cap.maxLevel
}

function upgradeRates(
  upgrades: SkillStats['evolutions'],
  name: string,
  learned: number
): SkillUpgradeRates {
  const picked = upgrades.find((upgrade) => upgrade.name === name)
  if (picked === undefined) {
    return [0, 0]
  }

  return [picked.type1 / learned, picked.type2 / learned]
}

export function skillAdoptionOf(
  stats: SkillStats,
  { name, level, maxLevel, evolutionNames, hasEnhancement }: SkillAdoptionTarget,
  minSample = SKILL_STATS_MIN_SAMPLE
): SkillAdoption | null {
  const { sampleSize, computedAt } = stats
  if (sampleSize < minSample) {
    return null
  }
  const skill = stats.skills.find((candidate) => candidate.name === name)
  if (skill === undefined || skill.learned === 0) {
    return { adoption: 0, levels: null, evolution: null, enhancement: null, sampleSize, computedAt }
  }
  const { learned, levels } = skill
  const evolution =
    evolutionNames !== null
      ? { names: evolutionNames, rates: upgradeRates(stats.evolutions, name, learned) }
      : null
  const enhancement = hasEnhancement ? upgradeRates(stats.enhancements, name, learned) : null
  const adoption = adoptedCountOf(levels) / sampleSize
  const levelCap = levelCapOf(stats, name)
  const levelDistribution = levelDistributionOf(levels, sampleSize, { level, maxLevel }, levelCap)

  return {
    adoption,
    levels: levelDistribution,
    evolution,
    enhancement,
    sampleSize,
    computedAt
  }
}
