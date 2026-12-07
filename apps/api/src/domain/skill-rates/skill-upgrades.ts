import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { records } from '#domain/equipment-simulation/index.js'
import { skillStyleOf, withSkillStyle } from './skill-style.js'

export interface SkillUpgradeChange {
  readonly skillId: string
  /** null이면 고르지 않은 것으로 본다. */
  readonly type: 1 | 2 | null
}

function changedUpgrades(
  worn: unknown,
  changes: readonly SkillUpgradeChange[]
): CharacterPayload[] {
  const changedIds = new Set<unknown>(changes.map(({ skillId }) => skillId))
  const kept = records(worn).filter(({ skillId }) => !changedIds.has(skillId))
  const picked = changes.flatMap(({ skillId, type }) => {
    if (type === null) {
      return []
    }

    return [{ skillId, type }]
  })

  return [...kept, ...picked]
}

export function upgradedCharacter(
  character: ScoreEngineInput,
  evolutions: readonly SkillUpgradeChange[],
  enhancements: readonly SkillUpgradeChange[]
): ScoreEngineInput | null {
  const style = skillStyleOf(character)

  if (style === null) {
    return null
  }

  const evolution = changedUpgrades(style.evolution, evolutions)
  const enhancement = changedUpgrades(style.enhancement, enhancements)

  return withSkillStyle(character, { ...style, evolution, enhancement })
}
