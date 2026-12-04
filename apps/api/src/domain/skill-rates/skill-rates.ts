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

export interface SkillRatesSimulation {
  /** 착용 무기가 없는 것처럼 지금 장비로 표를 만들 수 없으면 null이다. */
  readonly baseline: SkillRates | null
  /** 바꾼 캐릭터를 만들거나 계산할 수 없으면 null이다. */
  readonly simulated: SkillRates | null
}
