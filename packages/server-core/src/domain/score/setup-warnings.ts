import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { isNonblankString, isRecord } from '@dfragon/lib/utils/shape-check'
import { z } from 'zod'
import type { CharacterRole } from '#domain/character-role.js'
import { characterFromDetails } from '#domain/character-from-details.js'
import type { CharacterPayload } from '#domain/character-detail/index.js'
import { MaleCrusader } from '#domain/male-crusader.js'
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

export function isCrusaderBuffStat(
  jobName: unknown,
  role: CharacterRole | null | undefined,
  stat: ScoreMainStat
): boolean {
  return jobName === '프리스트(남)' && role === 'buffer' && (stat === '체력' || stat === '정신력')
}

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
      isCrusaderBuffStat(jobName, role, actualStat) &&
      isCrusaderBuffStat(jobName, role, expectedStat)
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

type EquipmentAmplification = Pick<
  Extract<SetupWarning, { kind: 'amplification' }>,
  'slotName' | 'actualStat'
>

export function equipmentAmplifications(equipment: unknown): EquipmentAmplification[] {
  if (!Array.isArray(equipment)) {
    return []
  }

  const amplifications: EquipmentAmplification[] = []
  for (const item of equipment) {
    if (
      !isRecord(item) ||
      !isNonblankString(item.slotName) ||
      typeof item.amplificationName !== 'string'
    ) {
      continue
    }

    const actualStat = amplificationStats.get(item.amplificationName)
    if (actualStat !== undefined) {
      amplifications.push({ slotName: item.slotName, actualStat })
    }
  }

  return amplifications
}

export function amplificationWarnings(
  amplifications: readonly EquipmentAmplification[],
  expectedStat: ScoreMainStat | undefined,
  jobName: unknown,
  role: CharacterRole | null | undefined
): SetupWarning[] {
  if (expectedStat === undefined) {
    return []
  }

  const warnings = amplifications
    .filter(({ actualStat }) => actualStat !== expectedStat)
    .map(
      ({ actualStat, slotName }): SetupWarning => ({
        kind: 'amplification',
        slotName,
        actualStat,
        expectedStat
      })
    )

  return filterCrusaderWarnings(warnings, jobName, role)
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

export function missingEnchantWarnings(equipment: unknown): SetupWarning[] {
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

export function setupWarningRole(
  character: CharacterPayload,
  skill: unknown
): 'dealer' | 'buffer' | null {
  const resolved = characterFromDetails(character, skill)
  if (resolved instanceof MaleCrusader) {
    const style = isRecord(skill) ? skill.style : null
    if (!isRecord(style) || !Array.isArray(style.active) || !Array.isArray(style.passive)) {
      return null
    }
  }

  const role = resolved?.role()
  if (role === 'dealer' || role === 'buffer') {
    return role
  }

  return null
}

export function awakeningCooldownWarnings(jobName: unknown, skill: unknown): SetupWarning[] | null {
  const style = isRecord(skill) ? skill.style : null
  if (typeof jobName !== 'string' || !isRecord(style)) {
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
      return []
    }
  }

  return [{ kind: 'awakeningCooldown', skillName }]
}

type IdentifiedCreature = CharacterPayload & { itemId: string }

function hasCreatureItemId(value: unknown): value is IdentifiedCreature {
  return isRecord(value) && isNonblankString(value.itemId)
}

export function identifyCreature(value: unknown): IdentifiedCreature | null | undefined {
  if (value === null || hasCreatureItemId(value)) {
    return value
  }

  return undefined
}

export function registeredBuffCreature(skill: unknown): IdentifiedCreature | null | undefined {
  if (!isRecord(skill)) {
    return undefined
  }
  const { buff } = skill
  if (buff === null) {
    return null
  }

  if (!isRecord(buff)) {
    return undefined
  }
  const { creature } = buff
  if (creature === null || (Array.isArray(creature) && creature.length === 0)) {
    return null
  }

  if (Array.isArray(creature) && hasCreatureItemId(creature[0])) {
    return creature[0]
  }

  return undefined
}

export function buffCreatureReplacementInput(
  input: ScoreEngineInput,
  current: ScoreEngineResult | null
): ScoreEngineInput | null {
  const { skill } = input.skill_style
  if (
    current?.calculator !== 'buff' ||
    current.score === null ||
    setupWarningRole(input.status, skill) !== 'buffer'
  ) {
    return null
  }

  const equipped = identifyCreature(input.creature.creature)
  const registeredSkill = input.buff_equip_creature.skill
  const registered = registeredBuffCreature(registeredSkill)
  if (
    equipped == null ||
    registered == null ||
    registered.itemId === equipped.itemId ||
    !isRecord(registeredSkill) ||
    !isRecord(registeredSkill.buff)
  ) {
    return null
  }

  return {
    ...input,
    buff_equip_creature: {
      ...input.buff_equip_creature,
      skill: {
        ...registeredSkill,
        buff: { ...registeredSkill.buff, creature: [equipped] }
      }
    }
  }
}

export function buffCreatureWarnings(
  current: ScoreEngineResult | null,
  replacement: ScoreEngineResult | null
): SetupWarning[] | null {
  if (
    current?.calculator !== 'buff' ||
    replacement?.calculator !== 'buff' ||
    current.score === null ||
    replacement.score === null ||
    current.versions.package !== replacement.versions.package ||
    current.versions.rules_rev !== replacement.versions.rules_rev ||
    current.versions.bundle_id !== replacement.versions.bundle_id
  ) {
    return null
  }

  if (replacement.score > current.score) {
    return [{ kind: 'buffCreature' }]
  }

  return []
}

export function setupWarnings(
  input: ScoreEngineInput,
  current: ScoreEngineResult | null,
  replacement: ScoreEngineResult | null = null
): SetupWarning[] {
  const { equipment } = input.equipment
  const { jobName } = input.status
  const { skill } = input.skill_style
  const warnings = [
    ...amplificationWarnings(
      equipmentAmplifications(equipment),
      current?.display.mainStat,
      jobName,
      current?.display.role
    ),
    ...missingEnchantWarnings(equipment)
  ]

  if (replacement !== null && buffCreatureReplacementInput(input, current) !== null) {
    warnings.push(...(buffCreatureWarnings(current, replacement) ?? []))
  }

  if (setupWarningRole(input.status, skill) === 'buffer') {
    warnings.push(...(awakeningCooldownWarnings(jobName, skill) ?? []))
  }

  return warnings
}
