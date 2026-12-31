import type { EnchantRole } from '@dfragon/lib/enchant-options'
import { isEnchantCategory, type SlotItemCategory } from '@dfragon/lib/lab-items'
import { hashKey, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { type CharacterCardScore, toScoreView } from '#entities/character'
import {
  characterSimulationQuery,
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  SIMULATION_DELAY_MS,
  type EquipmentSimulationChange
} from '#entities/character-detail'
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
  const query = characterSimulationQuery(
    comparison?.detail.character ?? null,
    hasChanges ? body : null,
    EQUIPMENT_SIMULATION_PATH,
    equipmentSimulationSchema
  )
  const requestKey = hasChanges ? hashKey(query.queryKey) : null
  const [settledKey, setSettledKey] = useState(debounceInitial ? null : requestKey)
  useEffect(() => {
    if (requestKey === settledKey) {
      return
    }

    const timer = setTimeout(() => setSettledKey(requestKey), SIMULATION_DELAY_MS)

    return () => clearTimeout(timer)
  }, [requestKey, settledKey])

  const settled = requestKey === settledKey
  const result = useQuery({ ...query, enabled: hasChanges && settled })

  if (!comparison) {
    return { status: 'hidden' }
  }

  if (body === null) {
    return { status: 'unavailable' }
  }

  if (!hasChanges) {
    const score = comparison.detail.card?.score

    return compareScores(role, score, score)
  }

  if (!settled || result.isPending) {
    return { status: 'loading' }
  }

  if (result.isError) {
    return { status: 'unavailable' }
  }

  return compareScores(role, result.data.baseline, result.data.simulated)
}
