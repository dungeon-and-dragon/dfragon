import { z } from 'zod'
import { adventureCharactersSchema } from '#entities/adventure-guild/@x/account'
import { accountRequest } from './account-request'

const ownedAdventure = z.object({
  adventureId: z.string(),
  adventureName: z.string(),
  needsVerification: z.boolean(),
  color: z.enum(['blue', 'green', 'yellow', 'pink', 'purple', 'gray']),
  defaultVisible: z.boolean()
})

const ownedAdventures = z.object({ adventures: z.array(ownedAdventure) })
export const characterVisibilitySchema = z.enum(['public', 'hidden', 'removed'])
const ownedCharacter = adventureCharactersSchema.shape.characters.element
  .extend({
    visible: z.boolean(),
    visibility: characterVisibilitySchema.optional()
  })
  .transform((character) => {
    const fallback = character.visible ? 'public' : 'hidden'
    const visibility: z.infer<typeof characterVisibilitySchema> = character.visibility ?? fallback

    return { ...character, visibility }
  })
const ownedRoster = adventureCharactersSchema.extend({
  characters: z.array(ownedCharacter),
  customOrder: z.boolean().default(false)
})

export const MAX_OWNED_ADVENTURES = 10
export type OwnedAdventure = z.infer<typeof ownedAdventure>
export type OwnedCharacter = z.infer<typeof ownedCharacter>
export type OwnedRoster = z.infer<typeof ownedRoster>

const basePath = '/account/adventures'

export function readOwnedAdventures(accountId: string, signal: AbortSignal) {
  return accountRequest(basePath, ownedAdventures, { accountId, signal })
}

export function ownedAdventurePath(adventureId: string): string {
  return `${basePath}/${encodeURIComponent(adventureId)}`
}

export function readOwnedAdventureRoster(
  { accountId, adventureId }: { accountId: string; adventureId: string },
  signal: AbortSignal
) {
  return accountRequest(`${ownedAdventurePath(adventureId)}/characters`, ownedRoster, {
    accountId,
    signal
  })
}
