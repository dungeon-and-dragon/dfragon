import { z } from 'zod'

const OATH_SET_ID_PATTERN = /^[1-9]\d{0,8}$/
const oathSetId = z.string().regex(OATH_SET_ID_PATTERN)
const nonblank = z.string().refine((value) => value.trim().length > 0)

export const changeBody = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.enum(['equipmentSet', 'weapon', 'uniqueItem']),
    id: nonblank,
    option: z.null(),
    shown: z.boolean()
  }),
  z.strictObject({
    kind: z.literal('oathSet'),
    id: oathSetId,
    option: z.null(),
    shown: z.boolean()
  }),
  z.strictObject({
    kind: z.literal('oathOption'),
    id: oathSetId,
    option: nonblank,
    shown: z.boolean()
  })
])
