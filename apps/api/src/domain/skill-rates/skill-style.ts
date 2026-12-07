import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'

export function skillStyleOf({ skill_style }: ScoreEngineInput): CharacterPayload | null {
  const { skill } = skill_style

  if (!isRecord(skill) || !isRecord(skill.style)) {
    return null
  }

  return skill.style
}

export function withSkillStyle(
  character: ScoreEngineInput,
  style: CharacterPayload
): ScoreEngineInput {
  const { skill } = character.skill_style
  const kept = isRecord(skill) ? skill : {}
  const skillStyle = { ...character.skill_style, skill: { ...kept, style } }

  return { ...character, skill_style: skillStyle }
}
