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

const itemSchema = z.object({ itemId: z.string(), itemName: z.string(), itemRarity: nullableText })
const crystalItemSchema = itemSchema.extend({ tune: z.number().nullable().default(null) })
const replacedSchema = itemSchema.nullable()
const itemDifference = { before: replacedSchema, after: replacedSchema }
const crystalDifference = {
  before: crystalItemSchema.nullable(),
  after: crystalItemSchema.nullable()
}
const textDifference = { before: nullableText, after: nullableText }
const numberDifference = { before: z.number().nullable(), after: z.number().nullable() }
const avatarSlot = { slotId: z.string(), slotName: z.string() }
const crystalSlot = z.int().min(0).max(10)

const avatarChangeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.enum(['avatar', 'clone']), ...avatarSlot, ...itemDifference }),
  z.object({ kind: z.literal('emblem'), ...avatarSlot, slotNo: z.int(), ...itemDifference }),
  z.object({ kind: z.literal('option'), ...avatarSlot, ...textDifference })
])

const oathChangeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('info'), ...itemDifference }),
  z.object({ kind: z.literal('crystal'), slotNo: crystalSlot, ...crystalDifference }),
  z.object({ kind: z.literal('tune'), slotNo: crystalSlot, item: itemSchema, ...numberDifference }),
  z.object({ kind: z.enum(['setName', 'setOptionName', 'setRarityName']), ...textDifference }),
  z.object({ kind: z.literal('point'), ...numberDifference }),
  z.object({ kind: z.literal('upgrade'), stepName: z.string(), ...textDifference })
])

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
      items: z.array(changeItemSchema),
      skillCode: nullableText.default(null),
      avatarChanges: z.array(avatarChangeSchema).optional(),
      oathChanges: z.array(oathChangeSchema).optional()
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
  skillCode: string | null
  avatarChanges: readonly z.infer<typeof avatarChangeSchema>[]
  oathChanges: readonly z.infer<typeof oathChangeSchema>[]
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
  time: number,
  change: Pick<CharacterHistory['changes'][number], 'avatarChanges' | 'oathChanges'>
): string[] {
  return SECTION_GROUPS.flatMap(({ label, sections }) => {
    if (label === '아바타' && change.avatarChanges !== undefined) {
      if (change.avatarChanges.length > 0) {
        return [label]
      }

      return []
    }

    if (label === '서약' && change.oathChanges !== undefined) {
      if (change.oathChanges.length > 0) {
        return [label]
      }

      return []
    }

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
      const changedSections = change.first
        ? []
        : changedSectionsAt(history.sectionChanges, time, change)
      if (!change.first && change.items.some((item) => item.kind === 'artifact')) {
        changedSections.unshift('아티팩트')
      }
      const fame = latestAt(history.basics, time)?.fame ?? null
      const latestScore = latestAt(scores, time)
      const score = latestScore?.value ?? null
      const approximate = latestScore?.approximate != null
      const avatarChanges = change.avatarChanges ?? []
      const oathChanges = change.oathChanges ?? []

      return { ...change, avatarChanges, oathChanges, changedSections, fame, score, approximate }
    })
    .toReversed()
}
