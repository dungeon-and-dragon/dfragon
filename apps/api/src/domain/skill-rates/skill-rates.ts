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
