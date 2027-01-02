import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import {
  EQUIPMENT_VARIANT_SLOTS,
  oathVariantOf,
  PRIMEVAL_OATH_CRYSTAL_LIMIT
} from '@dfragon/lib/equipment-variants'
import {
  draftOf,
  enchantLabelsOf,
  hasEquipmentItem,
  legacyTuneChoices,
  sameEnchantLabels,
  type SimulatorAction,
  type SimulatorChanges,
  type SimulatorRow,
  type SimulatorSlot,
  type SlotDraft,
  simulatorReducer,
  tuneLimitOf,
  tuneStagePatch,
  type VariantChoice,
  WEAPON_SLOT_ID
} from './simulator-draft'
import {
  crystalDraftOf,
  crystalItemOf,
  oathBodyChoiceIdOf,
  type SimulatorOath,
  type SimulatorOathCrystal
} from './simulator-oath'

export const BULK_ITEM_GRADES = ['에픽', '잠식', '축성', '흑아'] as const
export type BulkItemGrade = (typeof BULK_ITEM_GRADES)[number]
export const BULK_ENCHANT_TIERS = ['종결', '준종결'] as const
export type BulkEnchantTier = (typeof BULK_ENCHANT_TIERS)[number]

const ARMOR_SLOTS: readonly EnchantGradeSlot[] = ['JACKET', 'SHOULDER', 'PANTS', 'SHOES', 'WAIST']
const ACCESSORY_SLOTS: readonly EnchantGradeSlot[] = ['AMULET', 'WRIST', 'RING']
const ITEM_SLOTS: Readonly<Record<BulkItemGrade, readonly EnchantGradeSlot[]>> = {
  에픽: EQUIPMENT_VARIANT_SLOTS,
  잠식: ARMOR_SLOTS,
  축성: ARMOR_SLOTS,
  흑아: ACCESSORY_SLOTS
}

export type BulkChange =
  | Readonly<{ kind: 'item'; grade: BulkItemGrade }>
  | Readonly<{ kind: 'fullTune' }>
  | Readonly<{ kind: 'reinforce'; reinforce: number; amplified: boolean }>
  | Readonly<{ kind: 'enchant'; tier: BulkEnchantTier }>
  | Readonly<{ kind: 'bestOath' }>

export type BulkStatus = 'unavailable' | 'available' | 'applied'

const BEST_TIER = '종결'
const PRIMEVAL_GRADE = '태초'
const EPIC_GRADE = '에픽'
const NORMAL_KIND = '일반'

/** rows와 oath는 고른 장비 세트와 서약 세트로 옮긴 것이다. */
export type BulkTarget = Readonly<{
  rows: readonly SimulatorRow[]
  oath: SimulatorOath
}>

type BulkStep = Readonly<{ action: SimulatorAction; applied: boolean }>

function slotsOf(rows: readonly SimulatorRow[]): SimulatorSlot[] {
  return rows.flatMap((row) => (row.kind === 'equipment' ? [row.slot] : []))
}

function isItemGrade({ variant }: VariantChoice, grade: BulkItemGrade): boolean {
  if (variant === null) {
    return false
  }

  if (grade === EPIC_GRADE) {
    return variant.rarity === EPIC_GRADE && variant.kind === NORMAL_KIND
  }

  return variant.kind === grade
}

function slotStep(slot: SimulatorSlot, current: SlotDraft, draft: Partial<SlotDraft>): BulkStep {
  const next = { ...current, ...draft }
  const applied =
    next.variantId === current.variantId &&
    next.tune === current.tune &&
    next.reinforce === current.reinforce &&
    next.amplified === current.amplified &&
    next.enchantId === current.enchantId

  return { action: { type: 'change', slot, draft }, applied }
}

function itemSteps(
  grade: BulkItemGrade,
  { rows }: BulkTarget,
  changes: SimulatorChanges
): BulkStep[] {
  return slotsOf(rows).flatMap((slot) => {
    const choice = slot.variants.find((variant) => isItemGrade(variant, grade))

    if (choice === undefined) {
      return []
    }

    return [slotStep(slot, draftOf(slot, changes), { variantId: choice.id })]
  })
}

function tuneSteps({ rows }: BulkTarget, changes: SimulatorChanges): BulkStep[] {
  return slotsOf(rows).flatMap((slot) => {
    const current = draftOf(slot, changes)
    if (legacyTuneChoices(slot, current.variantId)) {
      return [slotStep(slot, current, tuneStagePatch(slot, current, 'complete'))]
    }
    const tune = tuneLimitOf(slot, current.variantId)

    if (tune === 0) {
      return []
    }

    return [slotStep(slot, current, { tune })]
  })
}

export function reinforceSlotsOf(
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges
): SimulatorSlot[] {
  return slotsOf(rows).filter(
    (slot) =>
      slot.slotId !== WEAPON_SLOT_ID &&
      slot.reinforceEditable &&
      hasEquipmentItem(slot, draftOf(slot, changes))
  )
}

function enchantSteps(
  tier: BulkEnchantTier,
  { rows }: BulkTarget,
  changes: SimulatorChanges
): BulkStep[] {
  return slotsOf(rows).flatMap((slot) => {
    const current = draftOf(slot, changes)
    const preferred = slot.enchantChoices.filter((choice) => choice.tier === tier)
    const choices = preferred.length
      ? preferred
      : slot.enchantChoices.filter((choice) => choice.tier === BEST_TIER)
    const [first] = choices

    if (first === undefined || !hasEquipmentItem(slot, current)) {
      return []
    }

    const labels = enchantLabelsOf(slot, current.enchantId)
    const alreadyBest = choices.some(({ options }) => sameEnchantLabels(options, labels))
    const enchantId = alreadyBest ? current.enchantId : first.id

    return [slotStep(slot, current, { enchantId })]
  })
}

function primevalCrystalsOf(
  oath: SimulatorOath,
  changes: SimulatorChanges
): readonly SimulatorOathCrystal[] {
  const isPrimeval = (crystal: SimulatorOathCrystal) =>
    crystalItemOf(crystal, changes.oath).rarity === 'primordial'

  const kept = oath.crystals.filter(isPrimeval)
  const others = oath.crystals.filter((crystal) => !isPrimeval(crystal))

  return [...kept, ...others].slice(0, PRIMEVAL_OATH_CRYSTAL_LIMIT)
}

function crystalSteps(
  oath: SimulatorOath,
  crystals: readonly SimulatorOathCrystal[],
  grade: string,
  changes: SimulatorChanges
): BulkStep[] {
  return crystals.flatMap((crystal): BulkStep[] => {
    const choice = crystal.choices.find((candidate) => candidate.grade === grade)

    if (choice === undefined) {
      return []
    }

    const current = crystalDraftOf(crystal, changes.oath)
    const draft = { variantId: choice.id, tune: choice.maxTune }
    const applied = current.variantId === draft.variantId && current.tune === draft.tune

    return [{ action: { type: 'crystal', oath, crystal, draft }, applied }]
  })
}

function oathSteps({ oath }: BulkTarget, changes: SimulatorChanges): BulkStep[] {
  const { body, setId } = oath

  if (setId === null) {
    return []
  }

  const bodyId = oathVariantOf(setId, PRIMEVAL_GRADE)?.id
  const bodyChoice = body?.choices.find(({ id }) => id === bodyId)
  const primeval = primevalCrystalsOf(oath, changes)
  const epic = oath.crystals.filter((crystal) => !primeval.includes(crystal))
  const bodySteps: BulkStep[] = []

  if (body !== null && bodyChoice !== undefined) {
    const applied = oathBodyChoiceIdOf(body, changes.oath) === bodyChoice.id
    bodySteps.push({ action: { type: 'oathBody', body, id: bodyChoice.id }, applied })
  }

  // 태초 결정 상한에 걸리지 않게 에픽으로 내릴 결정을 먼저 바꾼다.

  return [
    ...bodySteps,
    ...crystalSteps(oath, epic, EPIC_GRADE, changes),
    ...crystalSteps(oath, primeval, PRIMEVAL_GRADE, changes)
  ]
}

function stepsOf(bulk: BulkChange, target: BulkTarget, changes: SimulatorChanges): BulkStep[] {
  switch (bulk.kind) {
    case 'item':
      return itemSteps(bulk.grade, target, changes)
    case 'fullTune':
      return tuneSteps(target, changes)
    case 'reinforce': {
      const { reinforce, amplified } = bulk

      return reinforceSlotsOf(target.rows, changes).map((slot) =>
        slotStep(slot, draftOf(slot, changes), { reinforce, amplified })
      )
    }
    case 'enchant':
      return enchantSteps(bulk.tier, target, changes)
    case 'bestOath':
      return oathSteps(target, changes)
  }
}

export function bulkStatusOf(
  bulk: BulkChange,
  target: BulkTarget,
  changes: SimulatorChanges
): BulkStatus {
  const steps = stepsOf(bulk, target, changes)

  if (steps.length === 0) {
    return 'unavailable'
  }

  if (bulk.kind === 'item') {
    const expected = ITEM_SLOTS[bulk.grade].length
    if (steps.length !== expected) {
      return 'available'
    }
  }

  if (steps.every(({ applied }) => applied)) {
    return 'applied'
  }

  return 'available'
}

export function changeInBulk(
  changes: SimulatorChanges,
  bulk: BulkChange,
  target: BulkTarget
): SimulatorChanges {
  return stepsOf(bulk, target, changes)
    .filter(({ applied }) => !applied)
    .map(({ action }) => action)
    .reduce(simulatorReducer, changes)
}
