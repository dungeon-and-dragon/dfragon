import { skillLevelingAdvancementOf } from '@dfragon/lib/skill-window'
import {
  type SkillCharacter,
  type SkillSpCost,
  type SkillStyle,
  type SkillWindowCatalog,
  spSpentOf
} from './skill-window'

export type SkillPrerequisite = Readonly<{ skillId: number; level: number }>

export type SkillLevelingRule = Readonly<{
  skillId: number
  name: string
  sp: SkillSpCost
  levelCap: number
  prerequisites: readonly SkillPrerequisite[]
  linkedSource: number | null
  exclusiveWith: readonly number[]
}>

export type SkillLevelingRules = Readonly<{
  totalSp: number
  skills: ReadonlyMap<number, SkillLevelingRule>
}>

// 스킬 창 데이터 묶음의 skillId별 SP로 찍은 레벨이다.
export type SkillLevels = ReadonlyMap<number, number>

export type SkillRaiseBlock =
  | 'fixedLevel'
  | 'levelCap'
  | 'prerequisite'
  | 'exclusive'
  | 'notEnoughSp'

export type SkillLowerBlock = 'fixedLevel' | 'baseLevel' | 'requiredByNext'

export type LeveledSkill = Readonly<{
  skillId: number
  name: string
  level: number
  appliedLevel: number
  originalLevel: number
  baseLevel: number
  levelCap: number
  raiseBlock: SkillRaiseBlock | null
  lowerBlock: SkillLowerBlock | null
}>

export type SkillLeveling = Readonly<{
  totalSp: number
  remainingSp: number
  skills: ReadonlyMap<number, LeveledSkill>
}>

export type SkillLevelAction = 'raise' | 'lower' | 'raiseToMax' | 'lowerToMin'

const NO_SP_COST: readonly number[] = [0]

// 연동 스킬은 SP로 0과 1만 찍고, 1레벨 이상이면 계산 레벨이 원천 스킬 레벨을 따른다.
const LINKED_SKILL_SP_LEVEL = 1

function linkedSourceOf(
  skills: SkillWindowCatalog['job']['skills'],
  linkedSource: number | undefined
): number | null {
  if (linkedSource === undefined || skills[linkedSource] === undefined) {
    return null
  }

  return linkedSource
}

function levelCapOf(levelCap: number | undefined, linkedSource: number | null): number {
  const cap = levelCap ?? 0

  if (linkedSource === null) {
    return cap
  }

  return Math.min(cap, LINKED_SKILL_SP_LEVEL)
}

// 묶음에 115레벨 총 SP나 전직의 습득 상한이 없으면 옛 판이라 찍기를 끈다(null).
export function skillLevelingRulesOf(
  { job, totalSp }: SkillWindowCatalog,
  character: SkillCharacter
): SkillLevelingRules | null {
  if (totalSp === undefined || character.jobGrowName == null) {
    return null
  }

  const advancement = skillLevelingAdvancementOf(
    job.jobName,
    job.advancements,
    character.jobGrowName
  )
  const levelCaps = advancement?.levelCaps

  if (advancement === undefined || levelCaps === undefined || advancement.slots.length === 0) {
    return null
  }

  const skills = new Map<number, SkillLevelingRule>()

  for (const { skillId } of advancement.slots) {
    const skill = job.skills[skillId]

    if (skill === undefined || skills.has(skillId)) {
      continue
    }

    const key = String(skillId)
    const sp = {
      perLevel: skill.sp ?? NO_SP_COST,
      baseLevel: advancement.baseLevels?.[key] ?? 0,
      fixedLevel: skill.fixedLevel === true
    }

    const linkedSource = linkedSourceOf(job.skills, skill.linkedSource)
    const levelCap = levelCapOf(levelCaps[key], linkedSource)
    const prerequisites = skill.prerequisites ?? []
    const exclusiveWith = skill.exclusiveWith ?? []

    skills.set(skillId, {
      skillId,
      name: skill.name,
      sp,
      levelCap,
      prerequisites,
      linkedSource,
      exclusiveWith
    })
  }

  return { totalSp, skills }
}

// 응답의 스킬 ID는 API ID라 이름으로 잇는다. 응답에 없는 스킬은 기본 레벨(없으면 0)로 둔다.
// 응답은 연동 스킬에 원천 스킬과 같은 계산 레벨을 주므로(2026-12 운영 응답 대조), SP로 찍은 레벨로 되돌린다.
export function originalSkillLevelsOf(rules: SkillLevelingRules, style: SkillStyle): SkillLevels {
  const levelByName = new Map(
    [...style.active, ...style.passive].map((skill) => [skill.name, skill.level])
  )

  return new Map(
    [...rules.skills.values()].map(({ skillId, name, sp, linkedSource }) => {
      const level = levelByName.get(name) ?? sp.baseLevel

      if (linkedSource === null) {
        return [skillId, level]
      }

      return [skillId, Math.min(level, LINKED_SKILL_SP_LEVEL)]
    })
  )
}

function originalLevelOf(original: SkillLevels, skillId: number, sp: SkillSpCost): number {
  const level = original.get(skillId)

  if (level === undefined) {
    return sp.baseLevel
  }

  return level
}

function levelsOf(
  rules: SkillLevelingRules,
  original: SkillLevels,
  changes: SkillLevels
): SkillLevels {
  return new Map(
    [...rules.skills.values()].map(({ skillId, sp }) => {
      const originalLevel = originalLevelOf(original, skillId, sp)

      if (sp.fixedLevel) {
        return [skillId, originalLevel]
      }

      const level = changes.get(skillId) ?? originalLevel

      return [skillId, level]
    })
  )
}

function levelOf(levels: SkillLevels, skillId: number): number {
  const level = levels.get(skillId)

  if (level === undefined) {
    return 0
  }

  return level
}

function remainingSpOf(rules: SkillLevelingRules, levels: SkillLevels): number {
  let spent = 0

  for (const { skillId, sp } of rules.skills.values()) {
    spent += spSpentOf(sp, levelOf(levels, skillId))
  }

  return rules.totalSp - spent
}

function raiseBlockOf(
  { skillId, sp, levelCap, prerequisites, exclusiveWith }: SkillLevelingRule,
  levels: SkillLevels,
  remainingSp: number
): SkillRaiseBlock | null {
  const level = levelOf(levels, skillId)

  if (sp.fixedLevel) {
    return 'fixedLevel'
  }

  if (level >= levelCap) {
    return 'levelCap'
  }

  if (prerequisites.some((required) => levelOf(levels, required.skillId) < required.level)) {
    return 'prerequisite'
  }

  if (exclusiveWith.some((other) => levelOf(levels, other) >= 1)) {
    return 'exclusive'
  }

  const nextLevelSp = spSpentOf(sp, level + 1) - spSpentOf(sp, level)

  if (nextLevelSp > remainingSp) {
    return 'notEnoughSp'
  }

  return null
}

// 게임은 1레벨 이상 찍힌 뒤 스킬이 요구하는 레벨 아래로 선행 스킬을 내리지 못하게 막고, 뒤 스킬을 함께 내리지 않는다.
function levelRequiredByNextOf(
  rules: SkillLevelingRules,
  levels: SkillLevels,
  skillId: number
): number {
  let required = 0

  for (const next of rules.skills.values()) {
    if (levelOf(levels, next.skillId) < 1) {
      continue
    }

    for (const prerequisite of next.prerequisites) {
      if (prerequisite.skillId === skillId) {
        required = Math.max(required, prerequisite.level)
      }
    }
  }

  return required
}

function appliedLevelOf({ skillId, linkedSource }: SkillLevelingRule, levels: SkillLevels): number {
  const level = levelOf(levels, skillId)

  if (linkedSource === null || level < 1) {
    return level
  }

  return levelOf(levels, linkedSource)
}

function lowerBlockOf(
  rules: SkillLevelingRules,
  { skillId, sp }: SkillLevelingRule,
  levels: SkillLevels
): SkillLowerBlock | null {
  const level = levelOf(levels, skillId)

  if (sp.fixedLevel) {
    return 'fixedLevel'
  }

  if (level <= sp.baseLevel) {
    return 'baseLevel'
  }

  if (level <= levelRequiredByNextOf(rules, levels, skillId)) {
    return 'requiredByNext'
  }

  return null
}

export function skillLevelingOf(
  rules: SkillLevelingRules,
  original: SkillLevels,
  changes: SkillLevels
): SkillLeveling {
  const levels = levelsOf(rules, original, changes)
  const remainingSp = remainingSpOf(rules, levels)
  const skills = new Map(
    [...rules.skills.values()].map((rule): [number, LeveledSkill] => {
      const level = levelOf(levels, rule.skillId)
      const appliedLevel = appliedLevelOf(rule, levels)
      const originalLevel = originalLevelOf(original, rule.skillId, rule.sp)
      const raiseBlock = raiseBlockOf(rule, levels, remainingSp)
      const lowerBlock = lowerBlockOf(rules, rule, levels)

      return [
        rule.skillId,
        {
          skillId: rule.skillId,
          name: rule.name,
          level,
          appliedLevel,
          originalLevel,
          baseLevel: rule.sp.baseLevel,
          levelCap: rule.levelCap,
          raiseBlock,
          lowerBlock
        }
      ]
    })
  )

  return { totalSp: rules.totalSp, remainingSp, skills }
}

function raisedLevelOf(
  rules: SkillLevelingRules,
  rule: SkillLevelingRule,
  levels: SkillLevels,
  toMax: boolean
): number {
  const raised = new Map(levels)

  while (raiseBlockOf(rule, raised, remainingSpOf(rules, raised)) === null) {
    raised.set(rule.skillId, levelOf(raised, rule.skillId) + 1)

    if (!toMax) {
      break
    }
  }

  return levelOf(raised, rule.skillId)
}

function loweredLevelOf(
  rules: SkillLevelingRules,
  rule: SkillLevelingRule,
  levels: SkillLevels,
  toMin: boolean
): number {
  const level = levelOf(levels, rule.skillId)

  if (lowerBlockOf(rules, rule, levels) !== null) {
    return level
  }

  if (!toMin) {
    return level - 1
  }

  return Math.max(rule.sp.baseLevel, levelRequiredByNextOf(rules, levels, rule.skillId))
}

// 원래 레벨과 같아진 스킬은 바꾼 레벨에서 뺀다. 막힌 동작이면 바꾼 레벨을 그대로 돌려준다.
export function skillLevelChangesAfter(
  rules: SkillLevelingRules,
  original: SkillLevels,
  changes: SkillLevels,
  skillId: number,
  action: SkillLevelAction
): SkillLevels {
  const rule = rules.skills.get(skillId)

  if (rule === undefined) {
    return changes
  }

  const levels = levelsOf(rules, original, changes)
  const level =
    action === 'raise' || action === 'raiseToMax'
      ? raisedLevelOf(rules, rule, levels, action === 'raiseToMax')
      : loweredLevelOf(rules, rule, levels, action === 'lowerToMin')
  const originalLevel = originalLevelOf(original, skillId, rule.sp)
  const next = new Map(changes)

  if (level === originalLevel) {
    next.delete(skillId)
  } else {
    next.set(skillId, level)
  }

  return next
}
