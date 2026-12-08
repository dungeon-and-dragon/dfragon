import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { z } from 'zod'
import { skillStyleOf } from './skill-style.js'

const learnedSkills = z.array(z.object({ skillId: z.string() })).catch([])
const learnedStyle = z.object({ active: learnedSkills, passive: learnedSkills })

export function learnedSkillIdsOf(character: ScoreEngineInput): string[] {
  const parsed = learnedStyle.safeParse(skillStyleOf(character))

  if (!parsed.success) {
    return []
  }

  return [...parsed.data.active, ...parsed.data.passive].map(({ skillId }) => skillId)
}

const optionalText = z.string().nullable().default(null)
const optionalNumber = z.number().nullable().default(null)
const optionValue = z.union([z.number(), z.string()]).nullable()

const describedSkill = z.object({
  name: z.string(),
  type: z.enum(['active', 'passive']),
  desc: optionalText,
  levelInfo: z.object({
    optionDesc: optionalText,
    rows: z.array(
      z.object({
        level: z.int(),
        coolTime: optionalNumber,
        consumeMp: optionalNumber,
        optionValue: z
          .record(z.string(), optionValue)
          .nullish()
          .transform((values) => values ?? {})
      })
    )
  })
})

export interface SkillDescriptionLevel {
  readonly level: number
  /** 장비와 개화, 강화를 적용하지 않은 쿨타임(초)이다. */
  readonly cooldown: number | null
  readonly mp: number | null
  readonly values: Readonly<Record<string, number | string | null>>
}

export interface SkillDescription {
  readonly name: string
  readonly kind: 'active' | 'passive'
  readonly description: string | null
  /** `{value1}` 같은 자리에 레벨별 `values`의 값을 넣는 문장이다. */
  readonly effect: string | null
  readonly levels: readonly SkillDescriptionLevel[]
}

export function skillDescriptionOf(detail: CharacterPayload): SkillDescription | null {
  const parsed = describedSkill.safeParse(detail)

  if (!parsed.success) {
    return null
  }

  const { name, type, desc, levelInfo } = parsed.data
  const levels = levelInfo.rows.map((row) => ({
    level: row.level,
    cooldown: row.coolTime,
    mp: row.consumeMp,
    values: row.optionValue
  }))

  return { name, kind: type, description: desc, effect: levelInfo.optionDesc, levels }
}
