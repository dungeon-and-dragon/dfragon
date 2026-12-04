import {
  findOathCrystal,
  findOathCrystalVariant,
  findOathUpgradeOption,
  findOathVariant
} from '@dfragon/lib/equipment-variants'
import {
  combinedSetPointsOf,
  type MainSetPoint,
  type SetPointPart,
  setGradeOf,
  UPGRADE_OATH_POINT
} from '@dfragon/lib/set-points'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type {
  ScoreEngineInput,
  ScoreSimulationInput
} from '@dfragon/server-core/domain/score/index.js'

type SimulatedOath = NonNullable<ScoreSimulationInput['oath']>
type OathUpgrade = NonNullable<SimulatedOath['upgrade']>

const WEAPON_SLOT_ID = 'WEAPON'

type OathSetOption = Readonly<{ setItemId: string; otherSetOption: string }>

// 서약 세트와 짝이 되는 장비 세트, 두 세트가 다를 때 쓰는 선택지다. 게임 데이터로 확인한 규칙이 아니라 운영 DB 관측값이다.
// 2026-12-05에 두 세트가 다른 캐릭터는 서약 세트마다 수만 명이 이 선택지를 썼고, 다른 선택지는 세트마다 2명 이하였다.
const OATH_SET_OPTIONS: ReadonlyMap<number, OathSetOption> = new Map([
  [
    16201,
    { setItemId: '3af7c961e7d8cd8b5b42c5f82af2a0ad', otherSetOption: '그림자 : 죽음의 형상' }
  ],
  [16202, { setItemId: '4ee7bd5912cda6e2a24c1f36d5202b46', otherSetOption: '페어리 : 로열가드' }],
  [16203, { setItemId: '7f788a703a87d783079b41d0fe6448c9', otherSetOption: '황금 : 황금의 세계' }],
  [
    16204,
    { setItemId: 'b92ca7784123b5fea9cea40144925194', otherSetOption: '용투 : 세계를 태우는 불꽃' }
  ],
  [16205, { setItemId: '11f7d203a05ea6f13300c0facb39f11e', otherSetOption: '정화 : 찬란한 정화' }],
  [16206, { setItemId: '7c9c8335b72c2907df20786f8f5b27f0', otherSetOption: '행운 : 일궈낸 운명' }],
  [16207, { setItemId: '2877466bc2fc8bedf7799d88167c9fe3', otherSetOption: '한계 : 무한동력' }],
  [16208, { setItemId: '4e65968c4d30898e6879434dc641b6e4', otherSetOption: '자연 : 기상 이변' }],
  [
    16209,
    { setItemId: '854dc8c01b1bc231e132dae5df3c52bc', otherSetOption: '발키리 : 천벌의 날개' }
  ],
  [16210, { setItemId: '93e7825053bdec4e0f4c12837cf4f57e', otherSetOption: '여우 : 초월' }],
  [
    16211,
    { setItemId: 'e23286107ba4328af86c83aabc347e9e', otherSetOption: '무리 : 길잡이의 조력자' }
  ],
  [16212, { setItemId: '8e9cb65cb6285d7e2f084f440aa18870', otherSetOption: '마력 : 미스틱 웨폰' }]
])

function records(value: unknown): CharacterPayload[] {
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

function oathSection(oath: CharacterPayload): CharacterPayload {
  if (!isRecord(oath.oath)) {
    return {}
  }

  return oath.oath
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

function equipmentParts(equipment: readonly CharacterPayload[]): SetPointPart[] {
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

function wornUpgrade(info: unknown): OathUpgrade {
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

function setItemInfoOf(
  worn: readonly CharacterPayload[],
  main: MainSetPoint | null
): CharacterPayload[] {
  const grade = main !== null ? setGradeOf(main.point) : null

  if (main === null || grade === null) {
    return []
  }

  const kept = worn.find((info) => info.setItemId === main.setKey) ?? { setItemId: main.setKey }

  return [{ ...kept, setItemRarityName: grade }]
}

function oathSetInfoOf(
  worn: unknown,
  main: MainSetPoint | null,
  equipmentSetKey: string | null,
  wornEquipmentSetKeys: readonly unknown[]
): CharacterPayload | undefined | null {
  const grade = main !== null ? setGradeOf(main.point) : null

  if (main === null || grade === null) {
    return undefined
  }

  const setId = Number(main.setKey)
  const kept = isRecord(worn) && worn.setId === setId ? worn : { setId }
  const set = OATH_SET_OPTIONS.get(setId)

  if (set !== undefined && set.setItemId !== equipmentSetKey) {
    return { ...kept, setOptionName: set.otherSetOption, setRarityName: grade }
  }

  // 두 세트가 같으면 세 선택지 가운데 무엇을 고를지 알 수 없어, 착용 때도 두 세트가 같았던 지금 서약 세트일 때만 고른 선택지를
  // 그대로 쓴다.
  const wornSameSet = set === undefined || wornEquipmentSetKeys.includes(set.setItemId)

  if (kept === worn && wornSameSet) {
    return { ...kept, setRarityName: grade }
  }

  return null
}

/**
 * 엔진에 넘기던 `simulation`을 Neople 응답에 그대로 적용한 캐릭터를 만든다. 장비 세트와 서약 세트의 등급은 바꾼 장비와 서약으로
 * 시뮬레이터와 같은 세트 포인트 규칙으로 다시 정한다. `simulation`이 없으면 원본 그대로다. 장비 세트와 서약 세트가 새로 같아져
 * 선택지를 알 수 없거나, Neople 응답에 적용하는 규칙을 확인하지 않은 버프 강화 레벨, 스위칭 장비 수를 바꾸면 null이다.
 */
export function simulatedCharacter(input: ScoreEngineInput): ScoreEngineInput | null {
  const { simulation, ...worn } = input

  if (simulation === undefined) {
    return worn
  }

  if (simulation.buff !== undefined) {
    return null
  }

  const equipmentSlots = replacedBy(
    records(worn.equipment.equipment),
    simulation.equipment,
    'slotId'
  )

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
  const changesSets = simulation.equipment.length > 0 || simulation.oath !== undefined
  let equipment: CharacterPayload = { ...worn.equipment, equipment: equipmentSlots }
  let oathWithSet = oath

  if (changesSets) {
    const upgrade = simulation.oath?.upgrade ?? wornUpgrade(oath.info)
    const points = combinedSetPointsOf(
      equipmentParts(equipmentSlots),
      oathParts(oath),
      upgradePointOf(upgrade)
    )

    const wornSetItemInfo = records(worn.equipment.setItemInfo)
    const setItemInfo = setItemInfoOf(wornSetItemInfo, points.equipment)
    const equipmentSetKey = points.equipment?.setKey ?? null
    const wornSetKeys = wornSetItemInfo.map(({ setItemId }) => setItemId)
    const setInfo = oathSetInfoOf(oath.setInfo, points.oath, equipmentSetKey, wornSetKeys)

    if (setInfo === null) {
      return null
    }

    equipment = { ...equipment, setItemInfo }
    oathWithSet = { ...oath, setInfo }
  }

  const hasOath = isRecord(worn.oath.oath) || simulation.oath !== undefined
  const simulatedOath = hasOath ? { ...worn.oath, oath: oathWithSet } : worn.oath

  return { ...worn, equipment, avatar, creature, oath: simulatedOath }
}
