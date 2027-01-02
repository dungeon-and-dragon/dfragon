import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { WEAPON_RELEASE_MAX } from '@dfragon/lib/equipment-variants'
import { isOathSetOption } from '@dfragon/lib/oath-set-options'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { z } from 'zod'
import type {
  EquipmentSimulationRequest,
  EquipmentSimulationScores
} from '#application/equipment-simulation/index.js'
import type { SkillRatesGearChanges } from '#application/skill-rates/index.js'
import { simulatorCatalogChanges } from '#domain/equipment-simulation/index.js'
import { EquipmentSimulationFailure } from '#domain/equipment-simulation/index.js'
import type { SkillChanges } from '#domain/skill-rates/index.js'

const POTENCY_LIMIT = 100

// 12부위를 모두 바꾼 요청도 항목마다 100바이트 남짓이라, 운영 app과 같은 상한으로 넉넉히 둔다.
export const SIMULATION_BODY_LIMIT_BYTES = 16 * 1024

const equipmentChange = z.strictObject({
  slotId: z.enum(ENCHANT_GRADE_SLOTS),
  reinforce: z.int().min(0),
  amplified: z.boolean(),
  enchantId: z.string().nullable(),
  // 생략과 null은 착용한 아이템의 값을 그대로 둔다.
  variantId: z.string().nullable().default(null),
  tune: z.int().min(0).nullable().default(null),
  potency: z.int().min(0).max(POTENCY_LIMIT).nullable().default(null),
  release: z.int().min(0).max(WEAPON_RELEASE_MAX).nullable().default(null)
})

const oathUpgradeSelection = z.strictObject({
  step: z.int(),
  option: z.string()
})

const oathCrystalChange = z.strictObject({
  slotNo: z.int().min(0),
  tune: z.int().min(0).nullable().default(null),
  variantId: z.string().nullable().default(null)
})

const skillLevelChange = z.strictObject({
  skillId: z.string(),
  level: z.int().min(0)
})

const skillUpgradeChange = z.strictObject({
  skillId: z.string(),
  type: z.union([z.literal(1), z.literal(2)]).nullable()
})

function hasUniqueSkills(changes: readonly Readonly<{ skillId: string }>[]): boolean {
  return new Set(changes.map(({ skillId }) => skillId)).size === changes.length
}

const skillUpgradeChanges = z.array(skillUpgradeChange).refine(hasUniqueSkills).default([])

// 생략과 null은 착용한 아이템을 그대로 둔다.
const slotItemId = z.string().nullable().default(null)

const equipmentFields = {
  ...simulatorCatalogChanges,
  equipmentSet: z.string().nullable().default(null),
  equipment: z
    .array(equipmentChange)
    .refine((changes) => new Set(changes.map(({ slotId }) => slotId)).size === changes.length),
  title: slotItemId,
  creature: slotItemId,
  aura: slotItemId,
  oathSet: z.int().nullable().default(null),
  oathBody: z.string().nullable().default(null),
  oath: z
    .array(oathCrystalChange)
    .refine((changes) => new Set(changes.map(({ slotNo }) => slotNo)).size === changes.length)
    .default([]),
  // 생략과 null은 착용한 진의를 그대로 둔다.
  oathUpgrade: z.array(oathUpgradeSelection).nullable().default(null),
  // 생략과 null은 버프 강화 스킬 레벨, 짙편린 등록 수와 착용 아바타를 그대로 둔다.
  buffLevel: z.int().nullable().default(null),
  switchingEquipment: z.int().nullable().default(null),
  avatarPreset: z.literal('best').nullable().default(null)
}

// 웹은 스킬 퍼쿨에 보내는 본문을 장비 시뮬레이션에도 그대로 보내므로, 장비 시뮬레이션은 스킬 레벨 변경을 검사하지 않고 버린다.
const simulationRequest = z.strictObject({
  ...equipmentFields,
  skillLevels: z.unknown().optional()
})

const platinumLevel = z.int().nullable().default(null)

const platinumLevels = z.strictObject({
  title: platinumLevel,
  creature: platinumLevel,
  weaponAvatar: platinumLevel
})

const skillRatesRequest = z.strictObject({
  ...equipmentFields,
  skillLevels: z.array(skillLevelChange).refine(hasUniqueSkills).default([]),
  skillEvolutions: skillUpgradeChanges,
  skillEnhancements: skillUpgradeChanges,
  // 생략과 null은 착용한 선택지를 그대로 두고, 바꾼 세트에서 고를 수 없으면 가운데 선택지를 쓴다.
  oathSetOption: z.string().refine(isOathSetOption).nullable().default(null),
  platinumLevels: platinumLevels.prefault({})
})

type SimulationBody = z.output<typeof simulationRequest>

export interface SkillRatesRequest {
  readonly simulation: EquipmentSimulationRequest
  readonly skillChanges: SkillChanges
  readonly gearChanges: SkillRatesGearChanges
}

export type EquipmentSimulationResponse = EquipmentSimulationScores

function parseBody<Schema extends z.ZodType>(text: string, schema: Schema): z.output<Schema> {
  let body: unknown

  try {
    body = JSON.parse(text)
  } catch {
    throw new EquipmentSimulationFailure('request')
  }

  const parsed = schema.safeParse(body)

  if (!parsed.success) {
    throw new EquipmentSimulationFailure('request')
  }

  return parsed.data
}

function equipmentSimulationRequest(body: SimulationBody): EquipmentSimulationRequest {
  const {
    equipmentSet,
    equipment,
    title,
    creature,
    aura,
    oathSet,
    oathBody,
    oath,
    oathUpgrade,
    buffLevel,
    switchingEquipment,
    avatarPreset,
    avatarEmblems,
    buffPlatinum,
    artifacts,
    legendarySwitching
  } = body
  const slotItems = { title, creature, aura }

  return {
    equipmentSet,
    equipment,
    slotItems,
    oath: { set: oathSet, body: oathBody, crystals: oath, upgrade: oathUpgrade },
    buffLevel,
    switchingEquipment,
    avatarPreset,
    ...(avatarEmblems !== undefined ? { avatarEmblems } : {}),
    ...(buffPlatinum !== undefined ? { buffPlatinum } : {}),
    ...(artifacts !== undefined ? { artifacts } : {}),
    ...(legendarySwitching !== undefined ? { legendarySwitching } : {})
  }
}

// 한 화면에서 점수 worker에 동시에 보내던 캐릭터 수를 넘기지 않는다.
const orbBatch = z
  .array(z.strictObject({ serverId: z.string(), characterId: z.string() }))
  .min(1)
  .max(6)

export function parseOrbBatch(text: string) {
  const characters = parseBody(text, orbBatch)
  const identities = characters.map(({ serverId, characterId }) =>
    parseCharacterIdentity(serverId, characterId)
  )
  const keys = new Set(identities.map(({ serverId, characterId }) => serverId + '/' + characterId))
  if (keys.size !== identities.length) {
    throw new EquipmentSimulationFailure('request')
  }

  return identities
}

const orbIdQuery = z.string().transform(Number).pipe(z.int().positive())

export function parseOrbId(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined
  }

  const parsed = orbIdQuery.safeParse(value)

  if (!parsed.success || String(parsed.data) !== value) {
    throw new EquipmentSimulationFailure('request')
  }

  return parsed.data
}

export function parseSimulationRequest(text: string): EquipmentSimulationRequest {
  return equipmentSimulationRequest(parseBody(text, simulationRequest))
}

export function parseSkillRatesRequest(text: string): SkillRatesRequest {
  const body = parseBody(text, skillRatesRequest)
  const { skillLevels, skillEvolutions, skillEnhancements, oathSetOption, platinumLevels } = body
  const skillChanges = {
    levels: skillLevels,
    evolutions: skillEvolutions,
    enhancements: skillEnhancements
  }

  const simulation = equipmentSimulationRequest(body)
  const gearChanges = { oathSetOption, platinumLevels }

  return { simulation, skillChanges, gearChanges }
}
