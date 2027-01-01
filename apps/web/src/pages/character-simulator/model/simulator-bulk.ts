import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import {
  EQUIPMENT_VARIANT_SLOTS,
  oathVariantOf,
  PRIMEVAL_OATH_CRYSTAL_LIMIT
} from '@dfragon/lib/equipment-variants'
import {
  draftOf,
  enchantLabelsOf,
  REINFORCE_LIMIT,
  sameEnchantLabels,
  type SimulatorAction,
  type SimulatorChanges,
  type SimulatorRow,
  type SimulatorSlot,
  type SlotDraft,
  simulatorReducer,
  tuneLimitOf,
  type VariantChoice,
  variantChoiceOf,
  WEAPON_SLOT_ID
} from './simulator-draft'
import {
  crystalDraftOf,
  crystalItemOf,
  crystalTuneLimitOf,
  oathBodyChoiceIdOf,
  type SimulatorOath,
  type SimulatorOathCrystal
} from './simulator-oath'

export const BULK_ITEM_GRADES = ['에픽', '잠식', '축성', '흑아'] as const
export type BulkItemGrade = (typeof BULK_ITEM_GRADES)[number]

export const ARMOR_SLOTS: readonly EnchantGradeSlot[] = [
  'JACKET',
  'SHOULDER',
  'PANTS',
  'SHOES',
  'WAIST'
]
export const ACCESSORY_SLOTS: readonly EnchantGradeSlot[] = ['AMULET', 'WRIST', 'RING']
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
  | Readonly<{ kind: 'bestEnchant' }>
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
  selectedOnly?: boolean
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

// 비어 있는 부위는 아이템을 고른 뒤에만 강화, 증폭, 마법부여를 실을 수 있다.
function hasItem(slot: SimulatorSlot, draft: SlotDraft): boolean {
  return !slot.empty || variantChoiceOf(slot, draft.variantId) !== undefined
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

function tuneSteps(
  { rows, oath, selectedOnly }: BulkTarget,
  changes: SimulatorChanges
): BulkStep[] {
  const slotSteps = slotsOf(rows).flatMap((slot) => {
    const current = draftOf(slot, changes)
    const tune = tuneLimitOf(slot, current.variantId)

    if (tune === 0) {
      return []
    }

    return [slotStep(slot, current, { tune })]
  })

  if (selectedOnly) {
    return slotSteps
  }

  const crystalTuneSteps = oath.crystals.flatMap((crystal): BulkStep[] => {
    const current = crystalDraftOf(crystal, changes.oath)
    const tune = crystalTuneLimitOf(crystal, current.variantId)

    if (tune === 0) {
      return []
    }

    const action: SimulatorAction = { type: 'crystal', oath, crystal, draft: { tune } }

    return [{ action, applied: current.tune === tune }]
  })

  return [...slotSteps, ...crystalTuneSteps]
}

function reinforceSlotsOf(
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges,
  selectedOnly = false
): SimulatorSlot[] {
  return slotsOf(rows).filter(
    (slot) =>
      (selectedOnly || slot.slotId !== WEAPON_SLOT_ID) &&
      slot.reinforceEditable &&
      hasItem(slot, draftOf(slot, changes))
  )
}

function enchantSteps({ rows }: BulkTarget, changes: SimulatorChanges): BulkStep[] {
  return slotsOf(rows).flatMap((slot) => {
    const current = draftOf(slot, changes)
    const choices = slot.enchantChoices.filter(({ tier }) => tier === BEST_TIER)
    const [first] = choices

    if (first === undefined || !hasItem(slot, current)) {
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

      return reinforceSlotsOf(target.rows, changes, target.selectedOnly).map((slot) =>
        slotStep(slot, draftOf(slot, changes), { reinforce, amplified })
      )
    }
    case 'bestEnchant':
      return enchantSteps(target, changes)
    case 'bestOath':
      if (target.selectedOnly) {
        return []
      }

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
    const slots = ITEM_SLOTS[bulk.grade]
    const expected = target.selectedOnly
      ? slotsOf(target.rows).filter((slot) => slots.includes(slot.slotId)).length
      : slots.length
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

export function highestReinforceOf(
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges,
  selectedOnly = false
): number {
  const values = reinforceSlotsOf(rows, changes, selectedOnly).map(
    (slot) => draftOf(slot, changes).reinforce
  )

  return Math.min(REINFORCE_LIMIT, Math.max(0, ...values))
}
