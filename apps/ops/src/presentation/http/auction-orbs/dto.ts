import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { z } from 'zod'
import { iconField } from '#presentation/http/lab-fields.js'

const source = z
  .strictObject({
    content: z.enum(['michaela', 'diregie', 'antienbi']),
    kind: z.enum(['normal', 'special', 'hard', 'event']),
    stage: z
      .enum(['unknown', 'max'])
      .default('max')
      .transform(() => 'max' as const),
    startsOn: z.iso.date().nullable(),
    endsOn: z.iso.date().nullable()
  })
  .refine(({ content, kind, startsOn, endsOn }) => {
    if (kind === 'event') {
      return content === 'michaela' && startsOn !== null && endsOn !== null && startsOn < endsOn
    }

    if (startsOn !== null || endsOn !== null) {
      return false
    }

    if (kind === 'hard') {
      return content !== 'antienbi'
    }

    return (
      content === 'antienbi' ||
      (content === 'diregie' && kind === 'special') ||
      (content === 'michaela' && kind === 'normal')
    )
  })

function distinctSources(rows: z.infer<typeof source>[]): boolean {
  return rows.every(
    (row, i) =>
      !rows.slice(0, i).some((other) => {
        if (other.content !== row.content || other.kind !== row.kind) {
          return false
        }

        return (
          !row.startsOn ||
          !row.endsOn ||
          !other.startsOn ||
          !other.endsOn ||
          (row.startsOn < other.endsOn && other.startsOn < row.endsOn)
        )
      })
  )
}

const ITEM_ID = /^[a-f0-9]{32}$/
const name = z.string().trim().min(1).max(120)
export const saveBody = z.strictObject({
  id: z.int32().positive().nullable(),
  name,
  itemId: z.string().regex(ITEM_ID).nullable(),
  cardName: name,
  slot: z.enum(ENCHANT_GRADE_SLOTS),
  role: z.enum(['dealer', 'buffer']),
  icon: iconField
    .transform(
      ({ bytes, contentType }) =>
        `data:${contentType};base64,${Buffer.from(bytes).toString('base64')}`
    )
    .optional(),
  sources: z.array(source).min(1).max(64).refine(distinctSources)
})
