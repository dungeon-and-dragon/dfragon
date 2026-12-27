import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { isNonblankString, isRecord } from '@dfragon/lib/utils/shape-check'
import { z } from 'zod'
import type { CharacterRole } from '#domain/character-role.js'
import { characterFromDetails } from '#domain/character-from-details.js'
import type { ScoreEngineInput } from './input.js'
import type { ScoreEngineResult, ScoreMainStat } from './result.js'

const mainStat = z.enum(['힘', '지능', '체력', '정신력']) satisfies z.ZodType<ScoreMainStat>

const setupWarning = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('amplification'),
    slotName: z.string().trim().min(1),
    actualStat: mainStat,
    expectedStat: mainStat
  }),
  z.object({ kind: z.literal('missingEnchant'), slotName: z.string().trim().min(1) }),
  z.object({ kind: z.literal('buffCreature') }),
  z.object({ kind: z.literal('awakeningCooldown'), skillName: z.string().trim().min(1) })
])

export type SetupWarning = z.infer<typeof setupWarning>

// 묵상으로 두 스탯이 같아지면 엔진은 정신력을 반환하지만 체력 증폭도 유효하다.
function filterCrusaderWarnings(
  warnings: SetupWarning[],
  jobName: unknown,
  role: CharacterRole | null | undefined
): SetupWarning[] {
  if (jobName !== '프리스트(남)' || role !== 'buffer') {
    return warnings
  }

  return warnings.filter((warning) => {
    if (warning.kind !== 'amplification') {
      return true
    }

    const { actualStat, expectedStat } = warning

    return !(
      (actualStat === '체력' && expectedStat === '정신력') ||
      (actualStat === '정신력' && expectedStat === '체력')
    )
  })
}

export function parseSetupWarnings(
  value: unknown,
  { role, jobName }: { role: CharacterRole | null; jobName: string | null }
): SetupWarning[] {
  if (!Array.isArray(value)) {
    return []
  }

  const warnings = value.flatMap((item) => {
    const parsed = setupWarning.safeParse(item)

    if (!parsed.success) {
      return []
    }

    const warning = parsed.data
    if (
      role !== 'buffer' &&
      (warning.kind === 'awakeningCooldown' || warning.kind === 'buffCreature')
    ) {
      return []
    }

    return [warning]
  })

  return filterCrusaderWarnings(warnings, jobName, role)
}

const amplificationStats = new Map<string, ScoreMainStat>([
  ['차원의 힘', '힘'],
  ['차원의 지능', '지능'],
  ['차원의 체력', '체력'],
  ['차원의 정신력', '정신력']
])

const cooldownSkills = new Map([
  ['아처', '사운드 오브 뮤즈'],
  ['프리스트(남)', '운명의 창'],
  ['프리스트(여)', '리펜텐스 스매시'],
  ['마법사(여)', '테러블 로어'],
  ['거너(여)', 'suit::경로개척();']
])

function amplificationWarnings(
  equipment: unknown,
  expectedStat: ScoreMainStat | undefined
): SetupWarning[] {
  if (!Array.isArray(equipment) || expectedStat === undefined) {
    return []
  }

  const warnings: SetupWarning[] = []
  for (const item of equipment) {
    if (
      !isRecord(item) ||
      !isNonblankString(item.slotName) ||
      typeof item.amplificationName !== 'string'
    ) {
      continue
    }

    const actualStat = amplificationStats.get(item.amplificationName)
    if (actualStat !== undefined && actualStat !== expectedStat) {
      warnings.push({ kind: 'amplification', slotName: item.slotName, actualStat, expectedStat })
    }
  }

  return warnings
}

function arrayWithEffect(effect: z.ZodType) {
  return z
    .array(z.unknown())
    .refine((items) => items.some((item) => effect.safeParse(item).success))
}

const enchantText = z.string().trim().min(1)
const enchantValue = z.union([z.number(), enchantText])
const enchantStatus = z.object({ name: enchantText, value: enchantValue })
const enchantSkill = z.union([z.object({ name: enchantText }), z.object({ value: enchantValue })])
const enchantSkillGroup = z.object({ skills: arrayWithEffect(enchantSkill) })
const enchantEffect = z.union([
  z.object({ status: arrayWithEffect(enchantStatus) }),
  z.object({ reinforceSkill: arrayWithEffect(enchantSkillGroup) }),
  z.object({ explain: enchantText })
])

function missingEnchantWarnings(equipment: unknown): SetupWarning[] {
  if (!Array.isArray(equipment)) {
    return []
  }

  const warnings: SetupWarning[] = []
  for (const item of equipment) {
    if (
      isRecord(item) &&
      ENCHANT_GRADE_SLOTS.some((slot) => slot === item.slotId) &&
      isNonblankString(item.slotName) &&
      !enchantEffect.safeParse(item.enchant).success
    ) {
      warnings.push({ kind: 'missingEnchant', slotName: item.slotName })
    }
  }

  return warnings
}

function isBuffer(input: ScoreEngineInput): boolean {
  const { skill } = input.skill_style
  if (input.status.jobName === '프리스트(남)') {
    const style = isRecord(skill) ? skill.style : null
    if (!isRecord(style) || !Array.isArray(style.active) || !Array.isArray(style.passive)) {
      return false
    }
  }

  return characterFromDetails(input.status, skill)?.role() === 'buffer'
}

function missingCooldownSkill(input: ScoreEngineInput): string | null {
  const { jobName } = input.status
  const { skill } = input.skill_style
  const style = isRecord(skill) ? skill.style : null
  if (!isBuffer(input) || typeof jobName !== 'string' || !isRecord(style)) {
    return null
  }

  const skillName = cooldownSkills.get(jobName)
  const { active, evolution } = style
  if (skillName === undefined || !Array.isArray(active) || !Array.isArray(evolution)) {
    return null
  }

  const learned = active.find((entry) => isRecord(entry) && entry.name === skillName)
  if (learned !== undefined && !isNonblankString(learned.skillId)) {
    return null
  }

  for (const entry of evolution) {
    if (
      !isRecord(entry) ||
      !isNonblankString(entry.skillId) ||
      (entry.type !== 1 && entry.type !== 2)
    ) {
      return null
    }

    if (entry.skillId === learned?.skillId) {
      return null
    }
  }

  return skillName
}

export function buffCreatureReplacementInput(
  input: ScoreEngineInput,
  current: ScoreEngineResult | null
): ScoreEngineInput | null {
  if (current?.calculator !== 'buff' || current.score === null || !isBuffer(input)) {
    return null
  }

  const equipped = input.creature.creature
  const { skill } = input.buff_equip_creature
  if (
    !isRecord(equipped) ||
    !isNonblankString(equipped.itemId) ||
    !isRecord(skill) ||
    !isRecord(skill.buff)
  ) {
    return null
  }

  const { buff } = skill
  const registered = Array.isArray(buff.creature) ? buff.creature[0] : null
  if (
    !isRecord(registered) ||
    !isNonblankString(registered.itemId) ||
    registered.itemId === equipped.itemId
  ) {
    return null
  }

  return {
    ...input,
    buff_equip_creature: {
      ...input.buff_equip_creature,
      skill: { ...skill, buff: { ...buff, creature: [equipped] } }
    }
  }
}

function improvesBuffScore(
  current: ScoreEngineResult | null,
  replacement: ScoreEngineResult
): boolean {
  return (
    current?.calculator === 'buff' &&
    replacement.calculator === 'buff' &&
    current.score !== null &&
    replacement.score !== null &&
    replacement.score > current.score &&
    current.versions.package === replacement.versions.package &&
    current.versions.rules_rev === replacement.versions.rules_rev &&
    current.versions.bundle_id === replacement.versions.bundle_id
  )
}

export function setupWarnings(
  input: ScoreEngineInput,
  current: ScoreEngineResult | null,
  replacement: ScoreEngineResult | null = null
): SetupWarning[] {
  const { equipment } = input.equipment
  const warnings = [
    ...amplificationWarnings(equipment, current?.display.mainStat),
    ...missingEnchantWarnings(equipment)
  ]

  if (
    replacement !== null &&
    improvesBuffScore(current, replacement) &&
    buffCreatureReplacementInput(input, current) !== null
  ) {
    warnings.push({ kind: 'buffCreature' })
  }

  const skillName = missingCooldownSkill(input)
  if (skillName !== null) {
    warnings.push({ kind: 'awakeningCooldown', skillName })
  }

  return filterCrusaderWarnings(warnings, input.status.jobName, current?.display.role)
}
