import type { SkillLevelChange } from './skill-levels.js'
import type { SkillUpgradeChange } from './skill-upgrades.js'

export interface SkillChanges {
  readonly levels: readonly SkillLevelChange[]
  readonly evolutions: readonly SkillUpgradeChange[]
  readonly enhancements: readonly SkillUpgradeChange[]
}
