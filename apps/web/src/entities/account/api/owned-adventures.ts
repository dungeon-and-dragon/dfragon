import { z } from 'zod'
import { accountRequest } from './account-request'

const ownedAdventure = z.object({
  adventureId: z.string(),
  adventureName: z.string(),
  needsVerification: z.boolean(),
  alias: z.string().nullable(),
  color: z.enum(['blue', 'green', 'yellow', 'pink', 'purple', 'gray']),
  defaultVisible: z.boolean(),
  defaultWeekly: z.boolean()
})

const ownedAdventures = z.object({ adventures: z.array(ownedAdventure) })

export const MAX_OWNED_ADVENTURES = 10
export type OwnedAdventure = z.infer<typeof ownedAdventure>

export function readOwnedAdventures(accountId: string, signal: AbortSignal) {
  return accountRequest('/account/adventures', ownedAdventures, { accountId, signal })
}
