import { z } from 'zod'
import { characterSetsShape, storedCharacterSchema } from '#entities/ranking/@x/adventure-guild'
import { clearKind } from '#entities/character/@x/adventure-guild'
import { publicAdventureSchema } from './adventure-guild'

const clearNameSchema = z.object({ kind: clearKind, name: z.string() })

const stat = z.enum(['힘', '지능', '체력', '정신력'])
const setupWarning = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('amplification'),
    slotName: z.string().trim().min(1),
    actualStat: stat,
    expectedStat: stat
  }),
  z.object({ kind: z.literal('missingEnchant'), slotName: z.string().trim().min(1) }),
  z.object({ kind: z.literal('buffCreature') }),
  z.object({ kind: z.literal('awakeningCooldown'), skillName: z.string().trim().min(1) })
])
const setupWarnings = z
  .array(setupWarning.nullable().catch(null))
  .catch([])
  .transform((items) => items.filter((item) => item !== null))

const weeklyCharacterShape = { weeklyClears: z.array(clearNameSchema), setupWarnings }

export const adventureWeeklySchema = z.object({
  adventureName: z.string(),
  clearNames: z.array(clearNameSchema),
  characters: z.array(
    storedCharacterSchema.extend({
      ...characterSetsShape,
      ...weeklyCharacterShape
    })
  )
})

export const publicAdventureWeeklySchema = publicAdventureSchema.extend({
  clearNames: z.array(clearNameSchema),
  characters: z.array(publicAdventureSchema.shape.characters.element.extend(weeklyCharacterShape))
})

export type ClearName = z.infer<typeof clearNameSchema>
export type AdventureWeekly = z.infer<typeof adventureWeeklySchema>
export type PublicAdventureWeekly = z.infer<typeof publicAdventureWeeklySchema>
export type WeeklyCharacter = AdventureWeekly['characters'][number]
