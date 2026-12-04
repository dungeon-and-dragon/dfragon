import { type MainSetPoint, mainSetPointOf, type SetPointPart } from '@dfragon/lib/set-points'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import {
  type AppliedSimulation,
  equipmentParts,
  oathSection,
  records,
  type WornCharacter
} from './applied-simulation.js'
import {
  blessingFame,
  countsAmplify,
  countsRefine,
  FAME_STATUS,
  ITEM_RARITIES,
  jobTypesOf,
  MIST_OATH_NAME,
  mistAssimilationFame,
  OATH_SET_FAME,
  OATH_UPGRADE_FAME,
  isRefineUnknown,
  refineUpgradeStep,
  SET_ACTIVE_POINT,
  SET_GRADE_FAME,
  setExpandFame,
  solePenaltyFame,
  soleQualityFame,
  stepFame,
  upgradeFame,
  weaponReleaseFame,
  weaponTuneFame
} from './fame-tables.js'

/** 부위의 마법부여(`enchant`)와 고른 카드 이름으로 카드 명성을 찾는다. 카드를 하나로 정하지 못하면 null이다. */
export type CardFameOf = (
  slotId: string,
  enchant: unknown,
  cardName: string | null
) => number | null

const WEAPON_SLOT_ID = 'WEAPON'
const CREATURE_SLOT_ID = 'CREATURE'
const AURA_SLOT_ID = 'AURORA'
const AMPLIFY_PREFIX = '차원의 '

interface FameContext {
  readonly items: Readonly<Record<string, unknown>>
  readonly jobTypes: readonly number[] | null
  readonly refineUnknown: boolean
  readonly cardFameOf: CardFameOf
  /** 바꾼 마법부여마다 실험실 선택지에서 고른 카드 이름이다. 키는 부위 id다. */
  readonly cardNames: ReadonlyMap<string, string>
  /** 착용 마법부여만으로 정하지 못해 이력으로 정한 착용 카드 명성이다. 키는 부위 id다. */
  readonly wornCardFames: ReadonlyMap<string, number>
}

type Fame = number | null

function sum(values: readonly Fame[]): Fame {
  let total = 0

  for (const value of values) {
    if (value === null) {
      return null
    }

    total += value
  }

  return total
}

function difference(simulated: Fame, worn: Fame): Fame {
  if (simulated === null || worn === null) {
    return null
  }

  return simulated - worn
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical)
  }

  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .toSorted()
        .map((key) => [key, canonical(value[key])])
    )
  }

  return value
}

/** 객체 키 순서와 무관하게 비교한다. DB `jsonb`에서 읽은 값은 키 순서가 Neople 응답과 다르다. */
export function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right))
}

/** 양쪽 값이 같으면 계산하지 않아, 모르는 칸이 있어도 바꾸지 않은 칸은 0으로 상쇄된다. */
function changedFame<T>(worn: T, simulated: T, fameOf: (value: T) => Fame): Fame {
  if (sameValue(worn, simulated)) {
    return 0
  }

  return difference(fameOf(simulated), fameOf(worn))
}

function numberOf(value: unknown): number | null {
  if (typeof value !== 'number') {
    return null
  }

  return value
}

function itemFame(context: FameContext, itemId: unknown): Fame {
  if (typeof itemId !== 'string') {
    return 0
  }

  const detail = context.items[itemId]

  if (!isRecord(detail)) {
    return null
  }

  return numberOf(detail.fame)
}

// 같은 아이템이면 상세 없이 상쇄해, 상세에 명성이 없는 아이템도 강화만 바꾼 명성은 정한다.
function itemDelta(context: FameContext, wornId: unknown, simulatedId: unknown): Fame {
  if (wornId === simulatedId) {
    return 0
  }

  return difference(itemFame(context, simulatedId), itemFame(context, wornId))
}

function rarityOf(slot: CharacterPayload): number | null {
  const index = ITEM_RARITIES.indexOf(slot.itemRarity as (typeof ITEM_RARITIES)[number])

  if (index < 0) {
    return null
  }

  return index
}

function amplifiedStatOf(slot: CharacterPayload): string | null {
  const name = slot.amplificationName

  if (typeof name !== 'string') {
    return null
  }

  return name.replace(AMPLIFY_PREFIX, '')
}

function upgradeKey(slot: CharacterPayload | undefined): unknown {
  if (slot === undefined) {
    return null
  }

  const { itemAvailableLevel, itemRarity, reinforce, amplificationName, refine } = slot

  return [itemAvailableLevel, itemRarity, reinforce, amplificationName, refine]
}

function weaponUpgradeFame(
  context: FameContext,
  level: number,
  rarity: number,
  reinforce: number,
  amplified: boolean,
  refine: number
): Fame {
  const kind = amplified ? 'amplify' : 'normal'
  const upgraded = upgradeFame(level, rarity, true, kind, reinforce)

  if (refine === 0) {
    return upgraded
  }

  if (context.jobTypes === null || context.refineUnknown) {
    return null
  }

  const counted = countsRefine(context.jobTypes)

  if (counted === null) {
    return null
  }

  if (!counted) {
    return upgraded
  }

  const refined = upgradeFame(level, rarity, true, 'normal', refineUpgradeStep(level, refine))

  return Math.max(upgraded, refined)
}

function slotUpgradeFame(context: FameContext, slot: CharacterPayload | undefined): Fame {
  if (slot === undefined) {
    return 0
  }

  const level = numberOf(slot.itemAvailableLevel)
  const rarity = rarityOf(slot)
  const reinforce = numberOf(slot.reinforce) ?? 0

  if (level === null || rarity === null) {
    return null
  }

  const stat = amplifiedStatOf(slot)
  const amplified = stat !== null

  // 직업에 맞지 않는 스탯의 증폭은 증폭으로 세는지 강화로 세는지 정하지 못했다.
  if (amplified && (context.jobTypes === null || countsAmplify(context.jobTypes, stat) !== true)) {
    return null
  }

  if (slot.slotId === WEAPON_SLOT_ID) {
    const refine = numberOf(slot.refine) ?? 0

    return weaponUpgradeFame(context, level, rarity, reinforce, amplified, refine)
  }

  const kind = amplified ? 'amplify' : 'normal'

  return upgradeFame(level, rarity, false, kind, reinforce)
}

function tuneKey(slot: CharacterPayload | undefined): unknown {
  if (slot === undefined) {
    return null
  }

  return [slot.itemName, slot.itemAvailableLevel, slot.itemRarity, weaponTuneLevel(slot)]
}

function releaseOf(slot: CharacterPayload | undefined): number | null {
  const release = slot?.weaponRelease

  if (!isRecord(release)) {
    return null
  }

  return numberOf(release.value)
}

function releaseFame(release: number | null): number {
  if (release === null) {
    return 0
  }

  return weaponReleaseFame(release)
}

function weaponTuneLevel(slot: CharacterPayload | undefined): number {
  const [tune] = records(slot?.tune)
  const level = numberOf(tune?.level)

  if (level === null) {
    return 0
  }

  return level
}

// 방어구, 장신구, 특수장비의 조율은 세트 포인트로만 명성을 바꾼다.
function slotTuneFame(slot: CharacterPayload | undefined): Fame {
  const level = weaponTuneLevel(slot)

  if (slot === undefined || level === 0) {
    return 0
  }

  const rarity = rarityOf(slot)
  const itemLevel = numberOf(slot.itemAvailableLevel)

  if (typeof slot.itemName !== 'string' || rarity === null || itemLevel === null) {
    return null
  }

  return weaponTuneFame(slot.itemName, itemLevel, rarity, level)
}

// 무기 조율 명성은 이름, 레벨, 등급, 조율 단계로만 정해지므로 그 값이 같으면 다른 칸을 바꿔도 0이다.
function weaponTuneDelta(
  slotId: string,
  worn: CharacterPayload | undefined,
  simulated: CharacterPayload | undefined
): Fame {
  if (slotId !== WEAPON_SLOT_ID || sameValue(tuneKey(worn), tuneKey(simulated))) {
    return 0
  }

  return difference(slotTuneFame(simulated), slotTuneFame(worn))
}

function qualityOf(slot: CharacterPayload | undefined): number | null {
  const potency = slot?.potency

  if (!isRecord(potency)) {
    return null
  }

  return numberOf(potency.value)
}

function soleFame(quality: number | null): Fame {
  if (quality === null) {
    return 0
  }

  return soleQualityFame(quality)
}

function cardFame(
  context: FameContext,
  slotId: string,
  enchant: unknown,
  cardName: string | null
): Fame {
  if (!isRecord(enchant)) {
    return 0
  }

  return context.cardFameOf(slotId, enchant, cardName)
}

// 옵션이 같아도 명성이 다른 카드가 있어, 고른 카드는 옵션이 착용 카드와 같아도 이름으로 명성을 찾는다.
function cardDelta(
  context: FameContext,
  slotId: string,
  worn: CharacterPayload | undefined,
  simulated: CharacterPayload | undefined
): Fame {
  const cardName = context.cardNames.get(slotId) ?? null

  if (cardName === null && sameValue(worn?.enchant, simulated?.enchant)) {
    return 0
  }

  const wornCardFame =
    context.wornCardFames.get(slotId) ?? cardFame(context, slotId, worn?.enchant, null)

  return difference(cardFame(context, slotId, simulated?.enchant, cardName), wornCardFame)
}

function slotsById(
  slots: readonly CharacterPayload[],
  key: string
): Map<unknown, CharacterPayload> {
  return new Map(slots.map((slot) => [slot[key], slot]))
}

function equipmentSlotDelta(
  context: FameContext,
  slotId: string,
  worn: CharacterPayload | undefined,
  simulated: CharacterPayload | undefined
): Fame {
  if (sameValue(worn, simulated) && !context.cardNames.has(slotId)) {
    return 0
  }

  const itemChange = itemDelta(context, worn?.itemId, simulated?.itemId)

  const upgradeDelta = sameValue(upgradeKey(worn), upgradeKey(simulated))
    ? 0
    : difference(slotUpgradeFame(context, simulated), slotUpgradeFame(context, worn))

  const tuneDelta = weaponTuneDelta(slotId, worn, simulated)
  const releaseDelta = changedFame(releaseOf(worn), releaseOf(simulated), releaseFame)
  const enchantDelta = cardDelta(context, slotId, worn, simulated)
  const qualityDelta = changedFame(qualityOf(worn), qualityOf(simulated), soleFame)

  return sum([itemChange, upgradeDelta, tuneDelta, releaseDelta, enchantDelta, qualityDelta])
}

function equipmentDelta(context: FameContext, applied: AppliedSimulation): Fame {
  const worn = slotsById(records(applied.worn.equipment.equipment), 'slotId')
  const simulated = slotsById(applied.equipment, 'slotId')
  const slotIds = new Set([...worn.keys(), ...simulated.keys()])

  return sum(
    [...slotIds].map((slotId) =>
      equipmentSlotDelta(context, String(slotId), worn.get(slotId), simulated.get(slotId))
    )
  )
}

function apiSetPoint(info: unknown): number | null {
  if (!isRecord(info) || !isRecord(info.active) || !isRecord(info.active.setPoint)) {
    return null
  }

  return numberOf(info.active.setPoint.current)
}

// 세트 포인트는 착용 캐릭터의 API 값에 시뮬레이터 규칙으로 센 차이를 더해, 규칙이 세지 못한 보정 포인트를 착용 값 그대로 둔다.
function simulatedPoint(
  wornApi: number | null,
  wornMain: MainSetPoint | null,
  simulatedMain: MainSetPoint | null
): { worn: number; simulated: number } {
  const wornPoint = wornApi ?? wornMain?.point ?? 0
  const offset = wornPoint - (wornMain?.point ?? 0)

  if (simulatedMain === null) {
    return { worn: wornPoint, simulated: 0 }
  }

  const simulated = simulatedMain.point + offset

  return { worn: wornPoint, simulated }
}

function setFame(point: number): number {
  return stepFame(SET_GRADE_FAME, point) + setExpandFame(point)
}

/**
 * 켜진 장비 세트별 포인트다. 세트마다 자기 아이템의 포인트로 등급을 정하고, 세트가 없는 아이템의 포인트는 가장 높은 세트에만,
 * 서약에서 넘어온 포인트는 켜진 세트 모두에 더한다. 넘어온 포인트로만 켜질 세트가 있으면 켜지는지 몰라 null이다.
 */
function pointsBySet(
  parts: readonly SetPointPart[],
  combined: MainSetPoint | null
): Map<string, number> | null {
  const main = mainSetPointOf(parts)
  const points = new Map<string, number>()

  if (main === null || combined === null) {
    return points
  }

  const transfer = combined.point - main.point
  const own = new Map<string, number>()

  for (const { setKey, point } of parts) {
    if (setKey !== null) {
      own.set(setKey, (own.get(setKey) ?? 0) + point)
    }
  }

  for (const [setKey, point] of own) {
    if (setKey === main.setKey) {
      points.set(setKey, combined.point)
    } else if (point >= SET_ACTIVE_POINT) {
      points.set(setKey, point + transfer)
    } else if (point + transfer >= SET_ACTIVE_POINT) {
      return null
    }
  }

  return points
}

interface SetPoints {
  readonly worn: ReadonlyMap<string, number>
  readonly simulated: ReadonlyMap<string, number>
}

// 장비 세트도 simulatedPoint처럼 API 값에 규칙으로 센 차이를 더하고, 규칙이 세지 못한 API 세트는 바꾼 뒤에도 그대로 둔다.
function setPointsOf(applied: AppliedSimulation): SetPoints | null {
  const wornSlots = records(applied.worn.equipment.equipment)
  const wornRule = pointsBySet(equipmentParts(wornSlots), applied.wornSetPoints.equipment)
  const simulatedRule = pointsBySet(equipmentParts(applied.equipment), applied.setPoints.equipment)

  if (wornRule === null || simulatedRule === null) {
    return null
  }

  const api = new Map<string, number>()

  for (const info of records(applied.worn.equipment.setItemInfo)) {
    const point = apiSetPoint(info)

    if (typeof info.setItemId === 'string' && point !== null) {
      api.set(info.setItemId, point)
    }
  }

  const worn = new Map([...wornRule, ...api])
  const simulated = new Map([...api].filter(([setKey]) => !wornRule.has(setKey)))

  for (const [setKey, point] of simulatedRule) {
    const apiPoint = api.get(setKey)
    const wornPoint = wornRule.get(setKey)
    const offset = apiPoint !== undefined && wornPoint !== undefined ? apiPoint - wornPoint : 0

    simulated.set(setKey, point + offset)
  }

  return { worn, simulated }
}

function setsFame(points: ReadonlyMap<string, number>): number {
  return [...points.values()].reduce((total, point) => total + setFame(point), 0)
}

function setDelta(points: SetPoints): number {
  return setsFame(points.simulated) - setsFame(points.worn)
}

function soleCount(slots: readonly CharacterPayload[]): number {
  return slots.filter((slot) => qualityOf(slot) !== null).length
}

function solePenalty(slots: readonly CharacterPayload[], points: ReadonlyMap<string, number>) {
  const maxPoint = Math.max(0, ...points.values())

  return soleCount(slots) * solePenaltyFame(maxPoint)
}

// 유일 장비마다 장착한 세트 가운데 가장 높은 세트 포인트(서약에서 넘어온 포인트 포함)로 감점한다.
function solePenaltyDelta(applied: AppliedSimulation, points: SetPoints): number {
  const worn = solePenalty(records(applied.worn.equipment.equipment), points.worn)
  const simulated = solePenalty(applied.equipment, points.simulated)

  return worn - simulated
}

// 세트 구성과 유일 장비 수가 그대로면 세트와 감점 명성도 그대로라, 규칙으로 나누지 못하는 세트가 있어도 0이다.
function equipmentSetDelta(applied: AppliedSimulation): Fame {
  const wornSlots = records(applied.worn.equipment.equipment)
  const unchanged =
    sameValue(equipmentParts(wornSlots), equipmentParts(applied.equipment)) &&
    sameValue(applied.wornSetPoints.equipment, applied.setPoints.equipment) &&
    soleCount(wornSlots) === soleCount(applied.equipment)

  if (unchanged) {
    return 0
  }

  const points = setPointsOf(applied)

  if (points === null) {
    return null
  }

  return setDelta(points) + solePenaltyDelta(applied, points)
}

function oathSetFame(point: number): number {
  return stepFame(OATH_SET_FAME, point) + blessingFame(point)
}

function mistLevel(applied: AppliedSimulation): number {
  const section = applied.worn.mist_assimilation
  const mist = isRecord(section) ? section.mistAssimilation : null

  if (!isRecord(mist)) {
    return 0
  }

  const level = numberOf(mist.level)

  if (level === null) {
    return 0
  }

  return level
}

function mistFame(oath: CharacterPayload, level: number): number {
  const { info } = oath

  if (!isRecord(info) || info.itemName !== MIST_OATH_NAME) {
    return 0
  }

  return mistAssimilationFame(level)
}

function oathItemsDelta(
  context: FameContext,
  worn: CharacterPayload,
  simulated: CharacterPayload
): Fame {
  const wornInfo = isRecord(worn.info) ? worn.info : {}
  const simulatedInfo = isRecord(simulated.info) ? simulated.info : {}
  const wornCrystals = slotsById(records(worn.crystal), 'slotNo')
  const simulatedCrystals = slotsById(records(simulated.crystal), 'slotNo')
  const slotNos = new Set([...wornCrystals.keys(), ...simulatedCrystals.keys()])
  const crystalDeltas = [...slotNos].map((slotNo) =>
    itemDelta(context, wornCrystals.get(slotNo)?.itemId, simulatedCrystals.get(slotNo)?.itemId)
  )

  const bodyDelta = itemDelta(context, wornInfo.itemId, simulatedInfo.itemId)

  return sum([bodyDelta, ...crystalDeltas])
}

function oathDelta(context: FameContext, applied: AppliedSimulation): Fame {
  const wornOath = oathSection(applied.worn.oath)
  const wornMain = applied.wornSetPoints.oath
  const points = simulatedPoint(apiSetPoint(wornOath.setInfo), wornMain, applied.setPoints.oath)
  const setDeltaFame = oathSetFame(points.simulated) - oathSetFame(points.worn)
  const upgradeDelta = (applied.upgrade.length - applied.wornUpgrade.length) * OATH_UPGRADE_FAME
  const level = mistLevel(applied)
  const mistDelta = mistFame(applied.oath, level) - mistFame(wornOath, level)

  return sum([
    setDeltaFame,
    upgradeDelta,
    mistDelta,
    oathItemsDelta(context, wornOath, applied.oath)
  ])
}

// 오라 아바타의 아이템 명성은 캐릭터 명성에 들어가지 않는다.
function avatarSlotFame(context: FameContext, slot: CharacterPayload | undefined): Fame {
  if (slot === undefined) {
    return 0
  }

  const emblems = records(slot.emblems).map((emblem) => itemFame(context, emblem.itemId))
  const item = slot.slotId === AURA_SLOT_ID ? 0 : itemFame(context, slot.itemId)

  return sum([item, ...emblems])
}

function avatarDelta(context: FameContext, applied: AppliedSimulation): Fame {
  const worn = slotsById(records(applied.worn.avatar.avatar), 'slotId')
  const simulated = slotsById(records(applied.avatar.avatar), 'slotId')
  const slotIds = new Set([...worn.keys(), ...simulated.keys()])

  return sum(
    [...slotIds].map((slotId) =>
      changedFame(worn.get(slotId), simulated.get(slotId), (slot) => avatarSlotFame(context, slot))
    )
  )
}

function creatureFame(context: FameContext, creature: unknown): Fame {
  if (!isRecord(creature)) {
    return 0
  }

  const artifacts = records(creature.artifact).map((artifact) => itemFame(context, artifact.itemId))

  return sum([
    itemFame(context, creature.itemId),
    ...artifacts,
    cardFame(context, CREATURE_SLOT_ID, creature.enchant, null)
  ])
}

function creatureDelta(context: FameContext, applied: AppliedSimulation): Fame {
  return changedFame(applied.worn.creature.creature, applied.creature.creature, (creature) =>
    creatureFame(context, creature)
  )
}

/** 바꾼 서약 본체와 결정 가운데 상세가 없어 명성을 읽으려면 따로 받아야 하는 아이템이다. */
export function missingOathItemIds(applied: AppliedSimulation): string[] {
  const { info } = applied.oath
  const body = isRecord(info) ? [info.itemId] : []
  const crystals = records(applied.oath.crystal).map(({ itemId }) => itemId)
  const ids = [...body, ...crystals].filter(
    (itemId): itemId is string => typeof itemId === 'string' && !(itemId in applied.worn.items)
  )

  return [...new Set(ids)]
}

export function statusFame(status: unknown): number | null {
  const entries = isRecord(status) ? status.status : null
  const entry = records(entries).find(({ name }) => name === FAME_STATUS)

  return numberOf(entry?.value)
}

export function wornFame(worn: WornCharacter): number | null {
  return statusFame(worn.status)
}

interface JobOfStatus {
  readonly jobTypes: readonly number[] | null
  readonly refineUnknown: boolean
}

function jobOfStatus(status: CharacterPayload): JobOfStatus {
  const { jobName, jobGrowId } = status

  if (typeof jobName !== 'string' || typeof jobGrowId !== 'string') {
    return { jobTypes: null, refineUnknown: true }
  }

  const jobTypes = jobTypesOf(jobName, jobGrowId)
  const refineUnknown = isRefineUnknown(jobName, jobGrowId)

  return { jobTypes, refineUnknown }
}

/**
 * 착용 캐릭터의 명성에 바꾼 칸의 명성 차이를 더한다. 바꾼 칸 가운데 명성을 정하지 못한 것이 있으면 null이다.
 * 캐릭터 전체 명성은 다시 만들지 못해, 바꾸지 않은 칸은 착용 값 그대로 둔다.
 */
export function simulatedFame(
  applied: AppliedSimulation,
  cardFameOf: CardFameOf,
  cardNames: ReadonlyMap<string, string> = new Map(),
  wornCardFames: ReadonlyMap<string, number> = new Map()
): number | null {
  const baseline = wornFame(applied.worn)

  if (baseline === null) {
    return null
  }

  const job = jobOfStatus(applied.worn.status)
  const context: FameContext = {
    items: applied.worn.items,
    ...job,
    cardFameOf,
    cardNames,
    wornCardFames
  }

  const delta = sum([
    equipmentDelta(context, applied),
    equipmentSetDelta(applied),
    oathDelta(context, applied),
    avatarDelta(context, applied),
    creatureDelta(context, applied)
  ])

  if (delta === null) {
    return null
  }

  return baseline + delta
}
