import { z } from 'zod'

const observedAt = z.iso.datetime()
const changeValue = z.union([z.number(), z.string()]).nullable()
const nullableText = z.string().nullable()

const fieldChangeSchema = z.object({
  field: z.enum(['reinforce', 'amplify', 'refine', 'tune', 'enchant', 'rarity', 'point']),
  name: nullableText,
  before: changeValue,
  after: changeValue
})

const replacedSchema = z
  .object({ itemId: z.string(), itemName: z.string(), itemRarity: nullableText })
  .nullable()

const changeItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('equipment'),
    slotId: z.string(),
    slotName: z.string(),
    itemId: nullableText,
    itemName: nullableText,
    itemRarity: nullableText,
    replaced: replacedSchema,
    fields: z.array(fieldChangeSchema)
  }),
  z.object({
    kind: z.literal('artifact'),
    slotColor: z.string(),
    itemId: nullableText,
    itemName: nullableText,
    itemRarity: nullableText,
    replaced: replacedSchema
  }),
  z.object({
    kind: z.literal('set'),
    setItemId: z.string(),
    setItemName: z.string(),
    fields: z.array(fieldChangeSchema)
  })
])

export const characterHistorySchema = z.object({
  basics: z.array(z.object({ observedAt, fame: z.number().nullable() })),
  scores: z.array(
    z.object({
      observedAt,
      calculator: z.enum(['equipment', 'buff']),
      value: z.number(),
      approximate: z
        .object({ source: z.string().trim().min(1) })
        .nullable()
        .default(null)
    })
  ),
  sectionChanges: z.record(z.string(), z.array(observedAt)),
  nameChanges: z.array(
    z.object({
      kind: z.enum(['character', 'adventure']),
      at: observedAt,
      before: z.string(),
      after: z.string()
    })
  ),
  changes: z.array(
    z.object({
      observedAt,
      first: z.boolean(),
      setPoint: z.number().nullable(),
      mistLevel: z.number().nullable(),
      items: z.array(changeItemSchema)
    })
  )
})

export type CharacterHistory = z.infer<typeof characterHistorySchema>

export type HistoryChangeItem = z.infer<typeof changeItemSchema>

export type HistoryFieldChange = z.infer<typeof fieldChangeSchema>

export type HistoryNameChange = CharacterHistory['nameChanges'][number]

export type ScoreCalculator = CharacterHistory['scores'][number]['calculator']

export type HistoryPoint = Readonly<{
  observedAt: string
  first: boolean
  changedSections: readonly string[]
  items: readonly HistoryChangeItem[]
  fame: number | null
  score: number | null
  approximate: boolean
  setPoint: number | null
  mistLevel: number | null
}>

const SECTION_GROUPS = [
  { label: '아바타', sections: ['avatar'] },
  { label: '스킬', sections: ['skill_style'] },
  { label: '서약', sections: ['oath'] },
  { label: '버프 강화', sections: ['buff_equipment', 'buff_avatar', 'buff_creature'] },
  { label: '안개 융화', sections: ['mist_assimilation'] }
] as const

function latestAt<Row extends Readonly<{ observedAt: string }>>(
  rows: readonly Row[],
  time: number
): Row | undefined {
  return rows.findLast((row) => Date.parse(row.observedAt) <= time)
}

function changedSectionsAt(
  sectionChanges: CharacterHistory['sectionChanges'],
  time: number
): string[] {
  return SECTION_GROUPS.flatMap(({ label, sections }) => {
    const changed = sections.some((section) =>
      (sectionChanges[section] ?? []).some((at) => Date.parse(at) === time)
    )

    if (changed) {
      return [label]
    }

    return []
  })
}

export function toHistoryPoints(
  history: CharacterHistory,
  calculator: ScoreCalculator,
  limit = history.changes.length
): HistoryPoint[] {
  const scores = history.scores.filter((score) => score.calculator === calculator)

  return history.changes
    .slice(Math.max(0, history.changes.length - limit))
    .map((change) => {
      const time = Date.parse(change.observedAt)
      const changedSections = change.first ? [] : changedSectionsAt(history.sectionChanges, time)
      const fame = latestAt(history.basics, time)?.fame ?? null
      const latestScore = latestAt(scores, time)
      const score = latestScore?.value ?? null
      const approximate = latestScore?.approximate != null

      return { ...change, changedSections, fame, score, approximate }
    })
    .toReversed()
}
