import { jobStatusOf } from '@dfragon/lib/job-status'
import { isFiniteNumber, isRecord } from '@dfragon/lib/utils/shape-check'
import { dungeonCrit } from './dungeon-crit.js'
import type { ScoreEngineInput } from './input.js'
import type { ScoreEngineResult } from './result.js'

// 장비 점수의 솔플 조건은 지역 보정을 유지하면서 파티 버프의 스탯과 공격력만 뺀다.
const partyStat = 466250
const partyAttackBuff = 31215
const areaRate = 3.08
const areaStat = 2886
const baseStat = 800
const statStep = 100
const statMultiplierDivisor = 250

function dealerEfficiency(result: ScoreEngineResult) {
  const stats = result.dealerStats

  if (!stats || stats.partyAttack <= partyAttackBuff) {
    return null
  }

  const soloStat = stats.mainStat * (1 + areaRate) + areaStat + baseStat
  const statIncrease = statStep * (1 + areaRate)
  // 스탯 배율 1 + 스탯 / 250의 전후 비율이다.
  const statGain = (stat: number) => (statIncrease / (stat + statMultiplierDivisor)) * 100
  const mainStat = result.display.mainStat
  const dungeonElement = stats.dungeonElement
  const soloStatGain = statGain(soloStat)
  const partyStatGain = statGain(soloStat + partyStat)
  const soloAttackGain = (statStep / (stats.partyAttack - partyAttackBuff)) * 100
  const partyAttackGain = (statStep / stats.partyAttack) * 100

  return {
    role: 'dealer' as const,
    mainStat,
    dungeonElement,
    mainStatGain: { solo: soloStatGain, party: partyStatGain },
    attackGain: { solo: soloAttackGain, party: partyAttackGain }
  }
}

export function increasedBuffInput(
  input: ScoreEngineInput,
  result: ScoreEngineResult | null
): ScoreEngineInput | null {
  if (
    result?.calculator !== 'buff' ||
    result.score === null ||
    result.score <= 0 ||
    result.display.role !== 'buffer'
  ) {
    return null
  }

  const { jobId, jobGrowId, status } = input.status

  if (typeof jobId !== 'string' || typeof jobGrowId !== 'string' || !Array.isArray(status)) {
    return null
  }

  const profile = jobStatusOf(jobId, jobGrowId, 'buffer')

  if (profile?.role !== 'buffer') {
    return null
  }

  const stats = status.filter(isRecord)
  let highest: { row: Record<string, unknown>; value: number } | undefined

  for (const name of profile.mainStat) {
    const row = stats.find((stat) => stat.name === name)

    if (!row || !isFiniteNumber(row.value)) {
      return null
    }

    const preferCurrent =
      !highest ||
      row.value > highest.value ||
      (row.value === highest.value && name === result.display.mainStat)

    if (preferCurrent) {
      highest = { row, value: row.value }
    }
  }

  if (!highest) {
    return null
  }

  const { row: original, value } = highest
  const increased = { ...original, value: value + statStep }
  const updated = { ...input, status: { ...input.status } }
  updated.status.status = status.map((row) => (row === original ? increased : row))

  return updated
}

export function statusAnalysis(
  input: ScoreEngineInput,
  result: ScoreEngineResult | null,
  increased: ScoreEngineResult | null
) {
  if (result?.score == null) {
    return undefined
  }

  const crit = dungeonCrit(input)

  if (result.calculator === 'equipment') {
    const efficiency = dealerEfficiency(result)

    return { dungeonCrit: crit, efficiency }
  }

  if (result.score <= 0 || increased?.calculator !== 'buff' || increased.score === null) {
    return { dungeonCrit: crit, efficiency: null }
  }

  const mainStat = increased.display.mainStat
  const buffScoreGain = ((increased.score - result.score) / result.score) * 100

  return { dungeonCrit: crit, efficiency: { role: 'buffer' as const, mainStat, buffScoreGain } }
}
