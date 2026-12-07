import {
  findEquipmentVariant,
  findOathCrystal,
  findOathCrystalVariant,
  findOathUpgradeOption,
  findOathVariant
} from '@dfragon/lib/equipment-variants'
import {
  type CombinedSetPoints,
  combinedSetPointsOf,
  type SetPointPart,
  setGradeOf,
  UPGRADE_OATH_POINT
} from '@dfragon/lib/set-points'
import { type ItemView, itemRarityOfGrade } from '#entities/character'
import {
  draftOf,
  hasChanges,
  type SimulatorChanges,
  type SimulatorEquipmentSet,
  type SimulatorRow,
  variantChoiceOf
} from './simulator-draft'
import { crystalDraftOf, crystalItemOf, oathBodyItemOf, type SimulatorOath } from './simulator-oath'
import { upgradeOf } from './simulator-oath-upgrade'

const WEAPON_SLOT_ID = 'WEAPON'

export type SetPointView = Readonly<{ point: number; rarity: ItemView['rarity'] }>

export type SimulatorSetPoints = Readonly<{
  equipment: SetPointView | null
  oath: SetPointView | null
}>

function pointAt(tuneSetPoints: readonly number[], tune: number): number {
  return tuneSetPoints[Math.min(tune, tuneSetPoints.length - 1)]!
}

function equipmentParts(rows: readonly SimulatorRow[], changes: SimulatorChanges): SetPointPart[] {
  return rows.flatMap((row): SetPointPart[] => {
    if (row.kind !== 'equipment' || row.slot.slotId === WEAPON_SLOT_ID) {
      return []
    }

    const { slot } = row
    const draft = draftOf(slot, changes)
    const variant = variantChoiceOf(slot, draft.variantId)?.variant

    if (variant != null) {
      const setKey = findEquipmentVariant(variant.id)?.setItemId ?? null
      const point = pointAt(variant.tuneSetPoints, draft.tune)

      return [{ setKey, point }]
    }

    if (slot.wornSetPoint === null) {
      return []
    }

    return [{ setKey: slot.wornSetItemId, point: slot.wornSetPoint }]
  })
}

function oathParts(oath: SimulatorOath, changes: SimulatorChanges): SetPointPart[] {
  const body = oath.body !== null ? oathBodyItemOf(oath.body, changes.oath) : null
  const bodyMatch = body?.itemId != null ? findOathVariant(body.itemId) : null
  const bodySetKey = bodyMatch?.setId?.toString() ?? null
  const bodyParts =
    bodyMatch !== null ? [{ setKey: bodySetKey, point: bodyMatch.variant.setPoint }] : []
  const crystalParts = oath.crystals.flatMap((crystal): SetPointPart[] => {
    const item = crystalItemOf(crystal, changes.oath)
    const { tune } = crystalDraftOf(crystal, changes.oath)
    const match = item.itemId !== null ? findOathCrystalVariant(item.itemId) : null

    if (match !== null) {
      const setKey = match.setId.toString()
      const point = pointAt(match.variant.tuneSetPoints, tune)

      return [{ setKey, point }]
    }

    const known = item.itemName !== null ? findOathCrystal(item.itemName) : null

    if (known === null) {
      return []
    }

    const point = pointAt(known.tuneSetPoints, tune)

    return [{ setKey: null, point }]
  })

  return [...bodyParts, ...crystalParts]
}

function upgradeOathPointOf(oath: SimulatorOath, changes: SimulatorChanges): number {
  if (oath.upgrade === null) {
    return 0
  }

  const picked = upgradeOf(oath.upgrade, changes.oath.upgrade).filter(
    ({ step, option }) => findOathUpgradeOption(step, option)?.kind === 'Oathpoint'
  )

  return picked.length * UPGRADE_OATH_POINT
}

function toView(point: number): SetPointView {
  const rarity = itemRarityOfGrade(setGradeOf(point))

  return { point, rarity }
}

function wornView(point: number | null, rarity: ItemView['rarity']): SetPointView | null {
  if (point === null) {
    return null
  }

  return { point, rarity }
}

/** 지금 고른 장비와 서약으로 계산한 주 세트와 세트 포인트다. rows와 oath는 고른 세트로 옮긴 줄과 서약이다. */
export function simulatedSetPointsOf(
  rows: readonly SimulatorRow[],
  oath: SimulatorOath | null,
  changes: SimulatorChanges
): CombinedSetPoints {
  const equipment = equipmentParts(rows, changes)

  if (oath === null) {
    return combinedSetPointsOf(equipment, [], 0)
  }

  return combinedSetPointsOf(equipment, oathParts(oath, changes), upgradeOathPointOf(oath, changes))
}

export function simulatorSetPointsOf(
  rows: readonly SimulatorRow[],
  equipmentSet: SimulatorEquipmentSet,
  oath: SimulatorOath | null,
  changes: SimulatorChanges
): SimulatorSetPoints {
  if (!hasChanges(changes)) {
    const equipment = wornView(equipmentSet.point, equipmentSet.rarity)
    const wornOath = oath !== null ? wornView(oath.point, oath.rarity) : null

    return { equipment, oath: wornOath }
  }

  const combined = simulatedSetPointsOf(rows, oath, changes)
  const equipment = combined.equipment !== null ? toView(combined.equipment.point) : null
  const oathView = combined.oath !== null ? toView(combined.oath.point) : null

  return { equipment, oath: oathView }
}
