import { skillLevelingAdvancementOf, skillWindowAdvancementOf } from '@dfragon/lib/skill-window'
import { z } from 'zod'
import {
  MALE_CRUSADER_DEALER_SKILL,
  type MaleCrusaderRole,
  maleCrusaderRoleOf
} from '#entities/character/@x/catalog'
import {
  type CatalogAdvancement,
  type LearnedSkill,
  type SkillStyle,
  type SkillWindow,
  type SkillWindowCatalog,
  type UpgradeType,
  showsSkillChain,
  skillWindowForAdvancement,
  spSpentOf
} from './skill-window'

const skillIdSchema = z.int().nonnegative()
const slotSchema = skillIdSchema.nullable()
const upgradeSchema = z.object({ skillId: skillIdSchema, type: z.literal([1, 2]) })
const QUICK_SLOT_COUNT = 14
const CHAIN_SLOT_COUNT = 4
const CHARACTER_LEVEL = 115
const FINAL_AWAKENING = 3

export const decodedSkillCodeSchema = z.object({
  version: z.int().min(1).max(6),
  jobCode: z.int().min(0).max(17),
  jobId: z.string(),
  growtype: z.int().nonnegative(),
  awakening: z.int().min(0).max(FINAL_AWAKENING),
  level: z.int().nonnegative(),
  totalSp: z.int().nonnegative(),
  hasMasterContract: z.boolean(),
  isArena: z.boolean(),
  skills: z.array(z.object({ id: skillIdSchema, level: z.int().nonnegative() })),
  evolutions: z.array(upgradeSchema).nullable(),
  enhancements: z.array(upgradeSchema).nullable(),
  quickSlots: z.array(slotSchema).length(QUICK_SLOT_COUNT),
  chains: z
    .array(
      z.object({
        slots: z.tuple([slotSchema, slotSchema, slotSchema, slotSchema]),
        resetTimeMs: z.int().nonnegative()
      })
    )
    .nullable()
})

export type DecodedSkillCode = z.infer<typeof decodedSkillCodeSchema>

export type SkillTreeChain = Readonly<{
  slots: readonly (number | null)[]
  resetTimeMs: number
}>

export type NormalizedSkill = Readonly<{
  level: number | null
  spentSp: number | null
  source: 'reported' | 'base' | 'fixed' | 'linked' | 'unavailable' | 'unknown'
}>

type UpgradeMap = ReadonlyMap<number, UpgradeType>
type SkillTreeSections = Readonly<{
  evolutions: UpgradeMap | null
  enhancements: UpgradeMap | null
  quickSlots: readonly (number | null)[] | null
  chains: readonly SkillTreeChain[] | null
}>

export type NormalizedSkillTree = SkillTreeSections &
  Readonly<{
    catalog: SkillWindowCatalog
    advancement: CatalogAdvancement
    skills: ReadonlyMap<number, NormalizedSkill>
    unmatchedSkills: readonly LearnedSkill[]
    unavailableReason:
      | 'empty'
      | 'incomplete'
      | 'level'
      | 'awakening'
      | 'arena'
      | 'catalog'
      | 'unmatched'
      | null
    maleCrusaderRole: MaleCrusaderRole | 'unknown' | null
  }>

type SkillTreeInput = SkillTreeSections &
  Readonly<{
    levels: ReadonlyMap<number, number | null>
    incompleteLevels?: boolean
    unmatchedSkills: readonly LearnedSkill[]
    level: number | null
    awakened: boolean
    isArena: boolean
  }>

function unavailableReasonOf(
  catalog: SkillWindowCatalog,
  rules: CatalogAdvancement | undefined,
  input: SkillTreeInput
): NormalizedSkillTree['unavailableReason'] {
  if (input.levels.size === 0 && input.unmatchedSkills.length === 0) {
    return 'empty'
  }

  if (input.incompleteLevels) {
    return 'incomplete'
  }

  if (input.isArena) {
    return 'arena'
  }

  if (input.level !== CHARACTER_LEVEL) {
    return 'level'
  }

  if (!input.awakened) {
    return 'awakening'
  }

  if (
    catalog.totalSp === undefined ||
    rules?.baseLevels === undefined ||
    rules.levelCaps === undefined ||
    rules.slots.length === 0
  ) {
    return 'catalog'
  }

  if (
    !rules.slots.some(
      ({ skillId }) =>
        input.levels.get(skillId) != null && catalog.job.skills[skillId] !== undefined
    ) ||
    input.unmatchedSkills.some(({ name }) => name === null)
  ) {
    return 'unmatched'
  }

  return null
}

function normalizedSkillsOf(
  { job }: SkillWindowCatalog,
  advancement: CatalogAdvancement,
  rules: CatalogAdvancement | undefined,
  levels: SkillTreeInput['levels'],
  canCorrect: boolean
): Map<number, NormalizedSkill> {
  const skills = new Map<number, NormalizedSkill>()
  const ruleIds = new Set(rules?.slots.map(({ skillId }) => skillId))
  const ids = new Set([
    ...advancement.slots.map(({ skillId }) => skillId),
    ...ruleIds,
    ...levels.keys()
  ])

  for (const id of ids) {
    const skill = job.skills[id]
    const reported = levels.get(id)
    const cap = rules?.levelCaps?.[id]
    if (skill === undefined) {
      skills.set(id, { level: reported ?? null, spentSp: null, source: 'unknown' })
      continue
    }

    if (!canCorrect || !ruleIds.has(id) || cap === undefined || reported === null) {
      skills.set(id, { level: reported ?? null, spentSp: null, source: 'unavailable' })
      continue
    }

    const baseLevel = rules?.baseLevels?.[id] ?? 0
    const fixedLevel = skill.fixedLevel === true
    const level = reported ?? (fixedLevel ? cap : baseLevel)
    const invested = skill.linkedSource === undefined ? level : Math.min(level, 1)
    if (invested > cap || invested < baseLevel) {
      skills.set(id, { level, spentSp: null, source: 'unavailable' })
      continue
    }

    const spentSp = spSpentOf({ perLevel: skill.sp ?? [0], baseLevel, fixedLevel }, invested)
    const correction = fixedLevel ? 'fixed' : 'base'
    const source = reported !== undefined ? 'reported' : correction
    skills.set(id, { level, spentSp, source })
  }

  // 연동 스킬을 찍는 데 든 SP는 그대로 두고 화면에 보이는 레벨만 원천 스킬에 맞춘다.
  for (const [id, skill] of skills) {
    const sourceId = job.skills[id]?.linkedSource
    if (sourceId === undefined || !skill.level || skill.spentSp === null) {
      continue
    }

    const source = skills.get(sourceId)
    if (source?.spentSp == null || !source.level) {
      skills.set(id, { level: skill.level, spentSp: null, source: 'unavailable' })
      continue
    }

    skills.set(id, { ...skill, level: source.level, source: 'linked' })
  }

  return skills
}

function roleOf(
  catalog: SkillWindowCatalog,
  advancement: CatalogAdvancement,
  skills: ReadonlyMap<number, NormalizedSkill>
): NormalizedSkillTree['maleCrusaderRole'] {
  const { jobName } = catalog.job
  const character = { jobName, jobGrowName: advancement.name }
  if (maleCrusaderRoleOf(character, 'dealer') === null) {
    return null
  }

  const slot = advancement.slots.find(
    ({ skillId }) => catalog.job.skills[skillId]?.name === MALE_CRUSADER_DEALER_SKILL
  )
  const skill = slot && skills.get(slot.skillId)
  if (skill?.spentSp == null || skill.level === null) {
    return 'unknown'
  }

  if (skill.level > 0) {
    return 'dealer'
  }

  return 'buffer'
}

function normalize(
  catalog: SkillWindowCatalog,
  advancement: CatalogAdvancement,
  input: SkillTreeInput
): NormalizedSkillTree {
  const { job } = catalog
  const rules =
    advancement.growtype === 0
      ? skillLevelingAdvancementOf(job.jobName, job.advancements, advancement.name)
      : advancement
  const unavailableReason = unavailableReasonOf(catalog, rules, input)
  const skills = normalizedSkillsOf(
    catalog,
    advancement,
    rules,
    input.levels,
    unavailableReason === null
  )
  const maleCrusaderRole = roleOf(catalog, advancement, skills)
  const chains = showsSkillChain(job.jobName) ? input.chains : null

  return {
    catalog,
    advancement,
    skills,
    unmatchedSkills: input.unmatchedSkills,
    unavailableReason,
    maleCrusaderRole,
    evolutions: input.evolutions,
    enhancements: input.enhancements,
    quickSlots: input.quickSlots,
    chains
  }
}

function codeUpgradesOf(upgrades: DecodedSkillCode['evolutions']): UpgradeMap | null {
  return upgrades && new Map(upgrades.map(({ skillId, type }) => [skillId, type]))
}

export function normalizeSkillCode(
  catalog: SkillWindowCatalog,
  code: DecodedSkillCode
): NormalizedSkillTree | null {
  const { job } = catalog
  const selected = job.advancements.find(({ growtype }) => growtype === code.growtype)
  if (job.jobId !== code.jobId || selected === undefined) {
    return null
  }

  const layout = skillWindowAdvancementOf(job.jobName, job.advancements, selected.name)
  const advancement = layout?.growtype === 0 ? layout : selected
  if (advancement.slots.length === 0) {
    return null
  }

  return normalize(catalog, advancement, {
    levels: new Map(code.skills.map(({ id, level }) => [id, level])),
    unmatchedSkills: [],
    level: code.level,
    awakened: code.awakening === FINAL_AWAKENING,
    isArena: code.isArena,
    evolutions: codeUpgradesOf(code.evolutions),
    enhancements: codeUpgradesOf(code.enhancements),
    quickSlots: code.quickSlots,
    chains: code.chains
  })
}

type ApiSkillIds = ReadonlyMap<string, number>

type SkillStyleInput = { readonly [Key in keyof SkillStyle]?: SkillStyle[Key] | null }

function styleSectionOf<Key extends NonNullable<SkillStyle['missingSections']>[number]>(
  style: SkillStyleInput,
  section: Key
) {
  const entries = style[section]
  if (entries == null || style.missingSections?.includes(section)) {
    return null
  }

  return entries
}

function styleUpgradesOf(
  upgrades: SkillStyle['evolution'] | null,
  ids: ApiSkillIds
): UpgradeMap | null {
  if (upgrades === null) {
    return null
  }

  const picks = new Map<number, UpgradeType>()
  for (const { skillId, type } of upgrades) {
    const id = skillId !== null ? ids.get(skillId) : undefined
    if (id === undefined || (type !== 1 && type !== 2)) {
      return null
    }
    picks.set(id, type)
  }

  return picks
}

function styleChainsOf(chain: SkillStyleInput['chain'], ids: ApiSkillIds): SkillTreeChain[] | null {
  if (chain?.resetTime == null || chain.skills.length !== CHAIN_SLOT_COUNT) {
    return null
  }

  const slots: (number | null)[] = []
  for (const skillId of chain.skills) {
    const id = skillId !== null ? ids.get(skillId) : null
    if (id === undefined) {
      return null
    }
    slots.push(id)
  }

  return [{ slots, resetTimeMs: Math.round(chain.resetTime * 1000) }]
}

type SkillStyleCharacter = Readonly<{
  jobName: string | null
  jobGrowName: string | null
  level: number | null
}>

function awakeningOf(advancement: CatalogAdvancement, jobGrowName: string): number | null {
  if (jobGrowName.startsWith('眞')) {
    return FINAL_AWAKENING
  }

  const { name, awakeningNames } = advancement
  const index = awakeningNames.indexOf(jobGrowName)
  if (index === -1 && name === jobGrowName) {
    return 0
  }

  if (
    index === -1 ||
    index + 1 >= FINAL_AWAKENING ||
    name === jobGrowName ||
    index !== awakeningNames.lastIndexOf(jobGrowName)
  ) {
    return null
  }

  return index + 1
}

export function normalizeSkillStyle(
  catalog: SkillWindowCatalog,
  character: SkillStyleCharacter,
  style: SkillStyleInput,
  quickSlotCode?: DecodedSkillCode | null
): NormalizedSkillTree | null {
  const { job } = catalog
  const { jobGrowName } = character
  if (job.jobName !== character.jobName || jobGrowName === null) {
    return null
  }
  const advancement = skillWindowAdvancementOf(job.jobName, job.advancements, jobGrowName)
  if (!advancement?.slots.length) {
    return null
  }

  const byName = new Map<string, Set<number>>()
  for (const { skillId } of advancement.slots) {
    const name = job.skills[skillId]?.name
    if (name !== undefined) {
      const candidates = byName.get(name) ?? new Set<number>()
      byName.set(name, candidates.add(skillId))
    }
  }
  const ids = new Map<string, number>()
  const levels = new Map<number, number | null>()
  const unmatchedSkills: LearnedSkill[] = []
  const active = styleSectionOf(style, 'active')
  const passive = styleSectionOf(style, 'passive')
  for (const skill of [...(active ?? []), ...(passive ?? [])]) {
    const candidates = skill.name !== null ? byName.get(skill.name) : undefined
    if (candidates?.size !== 1) {
      for (const id of candidates ?? []) {
        levels.set(id, null)
      }
      unmatchedSkills.push(skill)
      continue
    }
    const [id] = candidates
    levels.set(id, skill.level)
    if (skill.skillId !== null) {
      ids.set(skill.skillId, id)
    }
  }

  const awakening = awakeningOf(advancement, jobGrowName)
  const quickSlots =
    quickSlotCode?.jobId === job.jobId &&
    quickSlotCode.growtype === advancement.growtype &&
    quickSlotCode.level === character.level &&
    quickSlotCode.awakening === awakening
      ? quickSlotCode.quickSlots
      : null

  return normalize(catalog, advancement, {
    levels,
    incompleteLevels: active === null || passive === null,
    unmatchedSkills,
    level: character.level,
    awakened: awakening === FINAL_AWAKENING,
    isArena: false,
    evolutions: styleUpgradesOf(styleSectionOf(style, 'evolution'), ids),
    enhancements: styleUpgradesOf(styleSectionOf(style, 'enhancement'), ids),
    quickSlots,
    chains: styleChainsOf(style.chain, ids)
  })
}

export function normalizedSkillWindowOf(
  tree: NormalizedSkillTree,
  includeSkill?: (skillName: string) => boolean
): SkillWindow {
  return skillWindowForAdvancement(
    tree.catalog,
    tree.advancement,
    (_, id) => {
      const level = tree.skills.get(id)?.level
      if (level == null) {
        return undefined
      }

      if (level === 0) {
        return null
      }

      const evolution = tree.evolutions?.get(id) ?? null
      const enhancement = tree.enhancements?.get(id) ?? null

      return { level, evolution, enhancement }
    },
    includeSkill
  )
}
