import {
  findOathCrystal,
  findOathCrystalVariant,
  findOathUpgradeOption,
  findOathVariant
} from '@dfragon/lib/equipment-variants'
import {
  type CombinedSetPoints,
  combinedSetPointsOf,
  type SetPointPart,
  UPGRADE_OATH_POINT
} from '@dfragon/lib/set-points'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type {
  ScoreEngineInput,
  ScoreSimulationInput
} from '@dfragon/server-core/domain/score/index.js'

import { registeredBuffAvatars } from './avatar.js'

type SimulatedOath = NonNullable<ScoreSimulationInput['oath']>

export type OathUpgrade = NonNullable<SimulatedOath['upgrade']>

export type WornCharacter = Omit<ScoreEngineInput, 'simulation'>

export interface AppliedSimulation {
  readonly worn: WornCharacter
  readonly equipment: readonly CharacterPayload[]
  readonly avatar: CharacterPayload
  readonly creature: CharacterPayload
  readonly buffAvatar: CharacterPayload
  /** `oath.oath`의 서약 본체와 결정을 바꾼 칸이다. 세트 정보는 착용 값 그대로다. */
  readonly oath: CharacterPayload
  readonly wornUpgrade: OathUpgrade
  readonly upgrade: OathUpgrade
  readonly wornSetPoints: CombinedSetPoints
  readonly setPoints: CombinedSetPoints
}

const WEAPON_SLOT_ID = 'WEAPON'

export function records(value: unknown): CharacterPayload[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.filter(isRecord)
}

function replacedBy(
  items: readonly CharacterPayload[],
  replacements: readonly CharacterPayload[],
  key: string
): CharacterPayload[] {
  const replaced = items.map((item) => {
    const replacement = replacements.find((candidate) => candidate[key] === item[key])

    if (replacement === undefined) {
      return item
    }

    return replacement
  })

  const added = replacements.filter(
    (replacement) => !items.some((item) => item[key] === replacement[key])
  )

  return [...replaced, ...added]
}

export function oathSection(oath: CharacterPayload): CharacterPayload {
  if (!isRecord(oath.oath)) {
    return {}
  }

  return oath.oath
}

function simulatedBuffAvatar(
  payload: CharacterPayload,
  changes: readonly CharacterPayload[] | undefined
): CharacterPayload {
  if (changes === undefined) {
    return payload
  }

  const skill = isRecord(payload.skill) ? payload.skill : {}
  const buff = isRecord(skill.buff) ? skill.buff : {}
  const avatar = replacedBy(registeredBuffAvatars(payload), changes, 'slotId')

  return { ...payload, skill: { ...skill, buff: { ...buff, avatar } } }
}

function simulatedOathSection(
  section: CharacterPayload,
  simulated: SimulatedOath | undefined
): CharacterPayload {
  if (simulated === undefined) {
    return section
  }

  const info = simulated.info ?? section.info
  const crystal =
    simulated.crystal !== undefined
      ? replacedBy(records(section.crystal), simulated.crystal, 'slotNo')
      : section.crystal

  return { ...section, info, crystal }
}

function tuneSetPointOf(slot: CharacterPayload): number | null {
  const [tune] = records(slot.tune)
  const setPoint = tune?.setPoint

  if (typeof setPoint !== 'number') {
    return null
  }

  return setPoint
}

/** 장비 세트 포인트를 세는 부위별 조각이다. 무기는 세트 포인트가 없다. */
export function equipmentParts(equipment: readonly CharacterPayload[]): SetPointPart[] {
  return equipment.flatMap((slot): SetPointPart[] => {
    const point = tuneSetPointOf(slot)

    if (slot.slotId === WEAPON_SLOT_ID || point === null) {
      return []
    }

    const setKey = typeof slot.setItemId === 'string' ? slot.setItemId : null

    return [{ setKey, point }]
  })
}

function tuneLevelOf(crystal: CharacterPayload): number {
  const { tune } = crystal

  if (!isRecord(tune) || typeof tune.level !== 'number') {
    return 0
  }

  return tune.level
}

function pointAt(tuneSetPoints: readonly number[], level: number): number {
  const point = tuneSetPoints[Math.min(level, tuneSetPoints.length - 1)]

  if (point === undefined) {
    return 0
  }

  return point
}

function crystalPart(crystal: CharacterPayload): SetPointPart | null {
  const level = tuneLevelOf(crystal)
  const match = typeof crystal.itemId === 'string' ? findOathCrystalVariant(crystal.itemId) : null

  if (match !== null) {
    const setKey = String(match.setId)
    const point = pointAt(match.variant.tuneSetPoints, level)

    return { setKey, point }
  }

  const known = typeof crystal.itemName === 'string' ? findOathCrystal(crystal.itemName) : null

  if (known === null) {
    return null
  }

  const point = pointAt(known.tuneSetPoints, level)

  return { setKey: null, point }
}

function oathParts(section: CharacterPayload): SetPointPart[] {
  const { info } = section
  const body =
    isRecord(info) && typeof info.itemId === 'string' ? findOathVariant(info.itemId) : null

  const bodySetKey = body?.setId?.toString() ?? null
  const bodyParts = body !== null ? [{ setKey: bodySetKey, point: body.variant.setPoint }] : []
  const crystalParts = records(section.crystal).flatMap((crystal) => {
    const part = crystalPart(crystal)

    if (part === null) {
      return []
    }

    return [part]
  })

  return [...bodyParts, ...crystalParts]
}

function upgradeOf(info: unknown): OathUpgrade {
  const upgrade = isRecord(info) ? info.oathUpgrade : null
  const options = isRecord(upgrade) ? records(upgrade.options) : []

  return options.map((option, index) => {
    const step = index + 1
    const name = typeof option.optionName === 'string' ? option.optionName : ''

    return { step, option: name }
  })
}

function upgradePointOf(upgrade: OathUpgrade): number {
  const oathPoints = upgrade.filter(
    ({ step, option }) => findOathUpgradeOption(step, option)?.kind === 'Oathpoint'
  )

  return oathPoints.length * UPGRADE_OATH_POINT
}

function setPointsOf(
  equipment: readonly CharacterPayload[],
  oath: CharacterPayload,
  upgrade: OathUpgrade
): CombinedSetPoints {
  return combinedSetPointsOf(equipmentParts(equipment), oathParts(oath), upgradePointOf(upgrade))
}

/** 세트 포인트는 착용 캐릭터와 바꾼 캐릭터를 시뮬레이터와 같은 세트 포인트 규칙으로 함께 센다. */
export function appliedSimulation(
  worn: WornCharacter,
  simulation: ScoreSimulationInput
): AppliedSimulation {
  const wornEquipment = records(worn.equipment.equipment)
  const equipment = replacedBy(wornEquipment, simulation.equipment, 'slotId')
  let avatar = worn.avatar

  if (simulation.avatar !== undefined) {
    const avatarSlots = replacedBy(records(worn.avatar.avatar), simulation.avatar, 'slotId')
    avatar = { ...worn.avatar, avatar: avatarSlots }
  }

  const creature =
    simulation.creature !== undefined
      ? { ...worn.creature, creature: simulation.creature }
      : worn.creature

  const wornOath = oathSection(worn.oath)
  const oath = simulatedOathSection(wornOath, simulation.oath)
  const wornUpgrade = upgradeOf(wornOath.info)
  const upgrade = simulation.oath?.upgrade ?? upgradeOf(oath.info)
  const wornSetPoints = setPointsOf(wornEquipment, wornOath, wornUpgrade)
  const setPoints = setPointsOf(equipment, oath, upgrade)

  return {
    worn,
    equipment,
    avatar,
    creature,
    buffAvatar: simulatedBuffAvatar(worn.buff_equip_avatar, simulation.buff?.avatar),
    oath,
    wornUpgrade,
    upgrade,
    wornSetPoints,
    setPoints
  }
}
