import type { EnchantRole } from '@dfragon/lib/enchant-options'
import { isEnchantCategory, type SlotItemCategory } from '@dfragon/lib/lab-items'
import { useMemo } from 'react'
import { type CharacterCardScore, toScoreView } from '#entities/character'
import {
  useSimulationQuery,
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  type EquipmentSimulationChange,
  type EquipmentSimulationResult
} from '#entities/character-detail'
import { useTopLoading } from '#shared/ui/use-top-loading'
import type { QuoteSection } from './enchant-quote'
import { findEnchantOption } from './enchant-stats'
import { SLOT_ITEMS, slotItemOption, type CharacterComparison } from './equipped-slot'

export type EnchantScoreResult =
  | Readonly<{ status: 'hidden' }>
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'unavailable' }>
  | Readonly<{
      status: 'success'
      baseline: number
      simulated: number
      scoreNote: string | undefined
      deltaNote: string | undefined
    }>

const UNAVAILABLE_SIMULATION = {
  status: 'success',
  simulation: { baseline: null, simulated: null },
  calculating: false
} as const satisfies EquipmentSimulationResult

type ScoreSimulationBody = { equipment: EquipmentSimulationChange[] } & Partial<
  Record<SlotItemCategory, string>
>

function scoreSimulationBody(
  { detail, slots, slotItems }: CharacterComparison,
  role: EnchantRole,
  sections: readonly QuoteSection[]
): ScoreSimulationBody | null {
  const body: ScoreSimulationBody = { equipment: [] }

  for (const { rows } of sections) {
    for (const { category, included, selected } of rows) {
      if (!included || !selected) {
        continue
      }

      if (isEnchantCategory(category)) {
        const option = findEnchantOption(slots, role, category, selected)
        const worn = detail.equipment.equipment.find(({ slotId }) => slotId === category)
        if (!option || worn?.itemId == null) {
          return null
        }

        body.equipment.push({
          slotId: category,
          enchantId: option.id,
          reinforce: worn.reinforce ?? 0,
          amplified: worn.amplificationName !== null,
          variantId: null,
          tune: null,
          potency: null,
          release: null
        })

        continue
      }

      const option = slotItemOption(slotItems, category, selected)
      if (!option) {
        return null
      }

      body[SLOT_ITEMS[category]] = option.id
    }
  }

  return body
}

function compareScores(
  role: EnchantRole,
  baseline: CharacterCardScore | null | undefined,
  simulated: CharacterCardScore | null | undefined
): EnchantScoreResult {
  const calculator = role === 'buffer' ? 'buff' : 'equipment'
  if (baseline?.calculator !== calculator || simulated?.calculator !== calculator) {
    return { status: 'unavailable' }
  }

  const before = toScoreView({ role, score: baseline })
  const after = toScoreView({ role, score: simulated })
  if (before.value === null || after.value === null) {
    return { status: 'unavailable' }
  }
  const scoreNote = after.approximate ? after.description : undefined
  const baselineNote = before.approximate ? before.description : undefined
  const deltaNote = scoreNote ?? baselineNote

  return {
    status: 'success',
    baseline: before.value,
    simulated: after.value,
    scoreNote,
    deltaNote
  }
}

export function useEnchantScore(
  comparison: CharacterComparison | null,
  role: EnchantRole,
  sections: readonly QuoteSection[],
  debounceInitial = false
): {
  score: EnchantScoreResult
  simulation: EquipmentSimulationResult
} {
  const characterRole = comparison?.detail.card?.role
  const matchesRole = characterRole === role || (role === 'dealer' && characterRole === 'synergy')
  const body = comparison && matchesRole ? scoreSimulationBody(comparison, role, sections) : null
  const hasChanges =
    body !== null &&
    (body.equipment.length > 0 ||
      body.title !== undefined ||
      body.creature !== undefined ||
      body.aura !== undefined)
  const score = comparison?.detail.card?.score ?? null
  const current = useMemo(() => ({ baseline: score, simulated: score }), [score])
  const result = useSimulationQuery(
    comparison?.detail.character ?? null,
    hasChanges ? body : null,
    EQUIPMENT_SIMULATION_PATH,
    equipmentSimulationSchema,
    { debounceInitial, context: role, current: body && !hasChanges ? current : undefined }
  )
  useTopLoading(result.status === 'success' && result.calculating)

  if (!comparison) {
    return { score: { status: 'hidden' }, simulation: UNAVAILABLE_SIMULATION }
  }

  if (body === null) {
    return { score: { status: 'unavailable' }, simulation: UNAVAILABLE_SIMULATION }
  }

  if (result.status === 'loading') {
    return { score: result, simulation: result }
  }

  if (result.status === 'error') {
    return { score: { status: 'unavailable' }, simulation: result }
  }

  const scores = compareScores(role, result.data.baseline, result.data.simulated)
  const simulation: EquipmentSimulationResult =
    scores.status === 'success'
      ? { status: 'success', simulation: result.data, calculating: result.calculating }
      : UNAVAILABLE_SIMULATION

  return { score: scores, simulation }
}
