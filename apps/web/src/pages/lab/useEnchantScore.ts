import type { EnchantRole } from '@dfragon/lib/enchant-options'
import { isEnchantCategory, type SlotItemCategory } from '@dfragon/lib/lab-items'
import { useMemo } from 'react'
import { type CharacterCardScore, toScoreView } from '#entities/character'
import {
  useSimulationQuery,
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  type EquipmentSimulationChange
} from '#entities/character-detail'
import { useTopLoading } from '#shared/ui/use-top-loading'
import type { QuoteSection } from './enchant-quote'
import { findEnchantOption } from './enchant-stats'
import type { CharacterComparison } from './equipped-slot'

type ScoreResult =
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

type ScoreSimulationBody = { equipment: EquipmentSimulationChange[] } & Partial<
  Record<SlotItemCategory, string>
>

const SLOT_ITEMS = { TITLE: 'title', CREATURE: 'creature', AURA: 'aura' } as const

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

      const key = SLOT_ITEMS[category]
      const options = slotItems
        .find(({ category }) => category === key)
        ?.tiers.flatMap(({ options }) => options)
      const option = options?.find(({ cards }) =>
        cards.some(
          ({ itemId, itemName }) => itemId === selected.itemId && itemName === selected.itemName
        )
      )
      if (!option) {
        return null
      }

      body[key] = option.id
    }
  }

  return body
}

function compareScores(
  role: EnchantRole,
  baseline: CharacterCardScore | null | undefined,
  simulated: CharacterCardScore | null | undefined
): ScoreResult {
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
): ScoreResult {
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
    return { status: 'hidden' }
  }

  if (body === null) {
    return { status: 'unavailable' }
  }

  if (result.status === 'loading') {
    return { status: 'loading' }
  }

  if (result.status === 'error') {
    return { status: 'unavailable' }
  }

  return compareScores(role, result.data.baseline, result.data.simulated)
}
