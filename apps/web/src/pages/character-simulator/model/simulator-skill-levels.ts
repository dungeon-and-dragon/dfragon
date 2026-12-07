import {
  type LeveledSkill,
  originalSkillLevelsOf,
  type SkillLeveling,
  type SkillLevelingRules,
  skillLevelChangesAfter,
  skillLevelingOf,
  skillLevelingRulesOf,
  type SkillLevels,
  type SkillStyle,
  type SkillWindow,
  type SkillWindowCatalog,
  type SkillWindowIcon,
  skillWindowOf,
  spSpentOf
} from '#entities/catalog'
import type { SimulationQueryResult } from '#pages/character-simulator/api/simulation-query'
import type {
  JobSkill,
  SkillRatesSimulation
} from '#pages/character-simulator/api/useSkillRatesSimulation'
import type { SkillLevelCell } from '#widgets/skill-window'
import type { SkillLevelChange } from './simulator-draft'

export type SimulatorSkillLeveling = Readonly<{
  rules: SkillLevelingRules
  original: SkillLevels
  changes: SkillLevels
  leveling: SkillLeveling
  skillWindow: SkillWindow
  requestChanges: readonly SkillLevelChange[]
}>

type SkillCharacter = Readonly<{ jobGrowName: string | null }>

const NO_CHANGES: SkillLevels = new Map()

function savedSkillLevelsIn(
  rules: SkillLevelingRules,
  saved: Readonly<Record<string, number>>
): SkillLevels {
  return new Map(
    Object.entries(saved)
      .map(([skillId, level]): [number, number] => [Number(skillId), level])
      .filter(([skillId]) => rules.skills.has(skillId))
  )
}

// 요청의 스킬 ID는 API ID라 배운 스킬과 퍼쿨 응답의 전직 스킬 목록에 이름으로 잇는다. 목록을 받기 전이거나 목록이 없는 옛 API면
// 배우지 않은 스킬은 API ID를 알 수 없어 보내지 않는다.
export function apiSkillIdsByName(
  style: SkillStyle,
  jobSkills: readonly JobSkill[]
): ReadonlyMap<string | null, string | null> {
  return new Map(
    [...jobSkills, ...style.active, ...style.passive].map((skill) => [skill.name, skill.skillId])
  )
}

function requestChangesOf(
  leveling: SkillLeveling,
  unchanged: SkillLeveling,
  style: SkillStyle,
  jobSkills: readonly JobSkill[]
): SkillLevelChange[] {
  const apiIdByName = apiSkillIdsByName(style, jobSkills)

  return [...leveling.skills.values()].flatMap((skill) => {
    const before = unchanged.skills.get(skill.skillId)
    const skillId = apiIdByName.get(skill.name)

    if (before === undefined || before.appliedLevel === skill.appliedLevel || skillId == null) {
      return []
    }

    return [{ skillId, level: skill.appliedLevel }]
  })
}

export const NO_JOB_SKILLS: readonly JobSkill[] = []

/** 받지 못했거나 목록이 없는 옛 API 응답이면 null이다. */
export function jobSkillsIn(
  result: SimulationQueryResult<SkillRatesSimulation | null>
): readonly JobSkill[] | null {
  const skills = result.status === 'success' ? result.data?.skills : undefined

  if (skills === undefined) {
    return null
  }

  return skills
}

/** 묶음에 찍기 규칙이 없는 옛 판이거나 캐릭터의 스킬 응답이 없으면 null이라 찍기를 끈다. */
export function simulatorSkillLevelingOf(
  catalog: SkillWindowCatalog | null,
  character: SkillCharacter,
  style: SkillStyle | null,
  saved: Readonly<Record<string, number>>,
  jobSkills: readonly JobSkill[]
): SimulatorSkillLeveling | null {
  if (catalog === null || style === null) {
    return null
  }

  const rules = skillLevelingRulesOf(catalog, character)
  const skillWindow = skillWindowOf(catalog, character, style)

  if (rules === null || skillWindow === null) {
    return null
  }

  const original = originalSkillLevelsOf(rules, style)
  const changes = savedSkillLevelsIn(rules, saved)
  const leveling = skillLevelingOf(rules, original, changes)
  const unchanged = skillLevelingOf(rules, original, NO_CHANGES)
  const requestChanges = requestChangesOf(leveling, unchanged, style, jobSkills)

  return { rules, original, changes, leveling, skillWindow, requestChanges }
}

export function skillLevelRecordOf(levels: SkillLevels): Record<string, number> {
  return Object.fromEntries([...levels].map(([skillId, level]) => [String(skillId), level]))
}

function levelIn(
  { original, changes }: Pick<SimulatorSkillLeveling, 'original' | 'changes'>,
  skillId: number
): number {
  const level = changes.get(skillId) ?? original.get(skillId)

  if (level === undefined) {
    return 0
  }

  return level
}

// 숫자 칸에 레벨을 바로 적으면 게임처럼 한 단계씩 올리거나 내리다가 막히는 곳에서 멈춘다. 방향을 처음에 정해, 소수를 적거나
// 한 단계에 여러 레벨이 바뀌어도 두 레벨 사이를 오가지 않는다.
export function skillLevelChangesTo(
  { rules, original, changes }: SimulatorSkillLeveling,
  skillId: number,
  target: number
): SkillLevels {
  let next = changes
  let level = levelIn({ original, changes: next }, skillId)
  const action = level < target ? 'raise' : 'lower'

  while (action === 'raise' ? level + 1 <= target : level - 1 >= target) {
    const stepped = skillLevelChangesAfter(rules, original, next, skillId, action)
    const steppedLevel = levelIn({ original, changes: stepped }, skillId)

    if (steppedLevel === level) {
      break
    }

    next = stepped
    level = steppedLevel
  }

  return next
}

export function skillLevelCellOf(skill: LeveledSkill, bonus: number): SkillLevelCell {
  const fixed = skill.raiseBlock === 'fixedLevel'
  const unlearnable = skill.raiseBlock === 'prerequisite' && skill.level === 0
  const level = unlearnable ? null : skill.level
  const dim = skill.level === 0
  const locked = fixed || unlearnable

  if (skill.level > skill.originalLevel) {
    return { level, bonus, tone: 'raised', dim, locked }
  }

  if (skill.level < skill.originalLevel) {
    return { level, bonus, tone: 'lowered', dim, locked }
  }

  if (fixed) {
    return { level, bonus, tone: 'fixed', dim, locked }
  }

  if (skill.raiseBlock === 'levelCap') {
    return { level, bonus, tone: 'capped', dim, locked }
  }

  return { level, bonus, tone: 'open', dim, locked }
}

export type SkillLevelDetail = Readonly<{
  skill: LeveledSkill
  icon: SkillWindowIcon | null
  /** 고정 레벨이거나 습득 상한에 닿았으면 null이다. */
  nextLevelSp: number | null
  /** 선행 스킬이 없으면 null이다. */
  prerequisites: string | null
}>

export function skillLevelDetailOf(
  { rules, leveling, skillWindow }: SimulatorSkillLeveling,
  skillId: number
): SkillLevelDetail | null {
  const skill = leveling.skills.get(skillId)
  const rule = rules.skills.get(skillId)

  if (skill === undefined || rule === undefined) {
    return null
  }

  const icon = skillWindow.icons.find((candidate) => candidate.skillId === skillId) ?? null
  const nextLevelSp =
    rule.sp.fixedLevel || skill.level >= skill.levelCap
      ? null
      : spSpentOf(rule.sp, skill.level + 1) - spSpentOf(rule.sp, skill.level)

  const required = rule.prerequisites.flatMap(({ skillId: requiredId, level }) => {
    const name = rules.skills.get(requiredId)?.name

    if (name === undefined) {
      return []
    }

    return [`${name} Lv ${level}`]
  })

  const prerequisites = required.length > 0 ? required.join(', ') : null

  return { skill, icon, nextLevelSp, prerequisites }
}
