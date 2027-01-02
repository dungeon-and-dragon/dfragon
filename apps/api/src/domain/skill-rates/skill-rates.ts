import type { SimulationMeta } from '#domain/equipment-simulation/index.js'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import { z } from 'zod'

const skillRatesJob = z.object({ jobId: z.string(), jobGrowId: z.string() })

export type SkillRatesJob = Readonly<z.output<typeof skillRatesJob>>

export interface SkillRateMultiplier {
  readonly kind: 'skill' | 'equipment' | 'passive'
  readonly name: string
  readonly rate: number
}

export interface SkillRateCooldownStep {
  readonly name: string
  /** 이 줄에서 쿨타임이 바뀐 비율이다. 5% 감소는 -0.05다. */
  readonly change: number
  readonly seconds: number
}

export interface SkillRateCooldown {
  /** `기본 쿨타임`이나, 쿨타임 대신 정해진 시간으로 나누는 스킬의 `기준 시간`이다. */
  readonly baseName: string
  readonly base: number
  readonly steps: readonly SkillRateCooldownStep[]
  readonly seconds: number
  /** 퍼쿨을 낼 때 계수를 나눈 초이고, 퍼쿨이 없으면 null이다. */
  readonly divisor: number | null
}

export interface SkillRateAttack {
  readonly coefficient: number
  readonly hits: number
  /** 소환수의 자동 공격처럼 시전과 무관하게 반복되는 공격의 주기다. 퍼쿨을 낼 때 `divisor` 대신 이 초로 나눈다. */
  readonly repeatSeconds?: number | undefined
}

/** 공격력을 모두 더하고 배율을 모두 곱하면 그 행의 계수다. */
export interface SkillRateBreakdown {
  readonly attacks: readonly SkillRateAttack[]
  readonly multipliers: readonly SkillRateMultiplier[]
  readonly cooldown: SkillRateCooldown | null
}

export interface SkillRateRow {
  readonly skillId: string
  readonly name: string
  readonly requiredLevel: number
  readonly learnedLevel: number
  readonly level: number
  readonly coefficient: number
  readonly cooldown: number | null
  readonly perCooldown: number | null
  /** 모듈이 계산 내역을 주지 않으면 null이다. */
  readonly breakdown: SkillRateBreakdown | null
}

export interface BossDamageRow {
  readonly skillId: string
  readonly kind: 'cast' | 'automatic' | 'interval'
  readonly seconds: number | null
  readonly coefficient: number
  readonly perCooldown: number | null
  readonly damage: number
}

export interface BossDamage {
  readonly version: '1'
  readonly name: string
  readonly maxHp: number
  readonly estimated: true
  readonly incompleteEquipment?: boolean | undefined
  readonly rows: readonly BossDamageRow[]
}

export interface SkillRates {
  readonly version: string
  readonly weapon: string
  readonly rows: readonly SkillRateRow[]
  readonly bossDamage?: BossDamage | null
}

export function skillRatesJobOf(basic: CharacterPayload): SkillRatesJob | null {
  const parsed = skillRatesJob.safeParse(basic)

  if (!parsed.success) {
    return null
  }

  return parsed.data
}

export interface JobSkill {
  readonly skillId: string
  readonly name: string
}

export interface SkillRatesSimulation {
  /** 착용 무기가 없는 것처럼 지금 장비로 표를 만들 수 없으면 null이다. */
  readonly baseline: SkillRates | null
  /** 바꾼 캐릭터를 만들거나 계산할 수 없으면 null이다. */
  readonly simulated: SkillRates | null
  /** 모듈이 다루는 그 전직의 스킬이다. 배우지 않은 스킬도 있어, 웹이 레벨을 바꿀 스킬의 skill id를 이름으로 찾는다. */
  readonly skills: readonly JobSkill[]
  readonly meta?: SimulationMeta
}

const namedSkill = z.object({ name: z.string() })

// Neople 스킬 상세의 schema가 이름을 보장하지만, 이 경계에서는 상세가 unknown 값이라 다시 좁힌다.
export function jobSkillsOf(details: Readonly<Record<string, CharacterPayload>>): JobSkill[] {
  return Object.entries(details).flatMap(([skillId, detail]) => {
    const parsed = namedSkill.safeParse(detail)

    if (!parsed.success) {
      return []
    }

    return [{ skillId, name: parsed.data.name }]
  })
}
