import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import { z } from 'zod'

const skillRatesJob = z.object({ jobId: z.string(), jobGrowId: z.string() })

export type SkillRatesJob = Readonly<z.output<typeof skillRatesJob>>

export interface SkillRateRow {
  readonly skillId: string
  readonly name: string
  readonly requiredLevel: number
  readonly learnedLevel: number
  readonly level: number
  readonly coefficient: number
  readonly cooldown: number | null
  readonly perCooldown: number | null
}

export interface SkillRates {
  readonly version: string
  readonly weapon: string
  readonly rows: readonly SkillRateRow[]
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
