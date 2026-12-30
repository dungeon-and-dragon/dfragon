import {
  type DecodedSkillCode,
  type EnhancementRow,
  type EvolutionRow,
  type NormalizedSkillTree,
  normalizeSkillCode,
  normalizedSkillWindowOf,
  skillEvolutionBranchesOf,
  type SkillWindowCatalog,
  type SkillUpgradeBoard
} from '#entities/catalog'
import { displayJobName } from '#entities/character'
import type { CodeInput } from '#pages/skill-code/api/skill-code'

function upgradesOf(tree: NormalizedSkillTree): SkillUpgradeBoard {
  const { catalog, skills } = tree
  const { job, marks } = catalog
  const evolutions: EvolutionRow[] = []
  const enhancements: EnhancementRow[] = []
  const picks = new Set([...(tree.evolutions?.keys() ?? []), ...(tree.enhancements?.keys() ?? [])])
  for (const skillId of picks) {
    const skill = job.skills[skillId]
    if (!skill) {
      continue
    }

    const branches = skillEvolutionBranchesOf(catalog, skillId)
    const level = skills.get(skillId)?.level ?? null
    const evolutionNames = branches ? ([branches[0].name, branches[1].name] as const) : null
    const row = {
      skillId,
      name: skill.name,
      requiredLevel: skill.requiredLevel,
      level,
      maxLevel: skill.maxLevel,
      icon: { sprite: job.sprite, ...skill.icon },
      evolutionNames,
      enhanceable: skill.enhancement !== undefined
    }
    const evolution = tree.evolutions?.get(skillId)
    const enhancement = tree.enhancements?.get(skillId)
    if (evolution && branches) {
      evolutions.push({ ...row, picked: evolution, branches })
    }

    if (enhancement) {
      enhancements.push({ ...row, picked: enhancement, branches: [{ type: 1 }, { type: 2 }] })
    }
  }

  function byLevel(a: EvolutionRow | EnhancementRow, b: EvolutionRow | EnhancementRow): number {
    return (a.requiredLevel ?? Infinity) - (b.requiredLevel ?? Infinity)
  }

  return { marks, evolutions: evolutions.sort(byLevel), enhancements: enhancements.sort(byLevel) }
}

function comparisonWarning(reason: NormalizedSkillTree['unavailableReason']): string | null {
  switch (reason) {
    case null:
      return null
    case 'level':
      return '115레벨 외, 비교 불가'
    case 'awakening':
      return '진 각성 전, 비교 불가'
    default:
      return '비교 불가'
  }
}

function jobLabelOf(tree: NormalizedSkillTree, code: DecodedSkillCode): string {
  const { jobName, advancements } = tree.catalog.job
  const selected =
    advancements.find(({ growtype }) => growtype === code.growtype) ?? tree.advancement
  const jobGrowName =
    selected.growtype === 0
      ? jobName
      : (selected.awakeningNames[code.awakening - 1] ?? selected.name)
  const role = tree.maleCrusaderRole === 'unknown' ? null : tree.maleCrusaderRole

  return displayJobName({ jobName, jobGrowName }, role)
}

export function skillViewOf(input: CodeInput, catalog: SkillWindowCatalog | null) {
  if (input.status !== 'loaded' || !catalog) {
    return null
  }

  const tree = normalizeSkillCode(catalog, input.decoded)
  if (!tree) {
    return null
  }

  const grid = normalizedSkillWindowOf(tree, (name) => name !== '스킬 체인')
  if (!grid.icons.length) {
    return null
  }

  return {
    tree,
    grid,
    upgrades: upgradesOf(tree),
    warning: comparisonWarning(tree.unavailableReason),
    jobName: jobLabelOf(tree, input.decoded),
    level: input.decoded.level
  }
}

export type SkillView = NonNullable<ReturnType<typeof skillViewOf>>
