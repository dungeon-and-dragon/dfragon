import { z } from 'zod'
import { type OwnedAdventure, accountRequest } from '#entities/account'
import { adventureCharactersSchema, adventureWeeklySchema } from '#entities/adventure-guild'

const basePath = '/account/adventures'
const characterSchema = adventureCharactersSchema.shape.characters.element.extend({
  visible: z.boolean(),
  weekly: z.boolean()
})
const rosterSchema = adventureCharactersSchema.extend({
  characters: z.array(characterSchema),
  customOrder: z.boolean().default(false)
})
const empty = z.undefined()

export type OwnedCharacter = z.infer<typeof characterSchema>
export type OwnedRoster = z.infer<typeof rosterSchema>
export type AdventureSettingsPatch = Partial<
  Pick<OwnedAdventure, 'alias' | 'color' | 'defaultVisible' | 'defaultWeekly'>
>
export type CharacterFlags = Pick<OwnedCharacter, 'visible' | 'weekly'>
export type CharacterTarget = Pick<OwnedCharacter, 'serverId' | 'characterId'>
export type Owner = { accountId: string; adventureId: string }

export function ownedAdventurePath(adventureId: string): string {
  return `${basePath}/${encodeURIComponent(adventureId)}`
}

export function loadRoster(owner: Owner, signal: AbortSignal) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/characters`, rosterSchema, {
    accountId: owner.accountId,
    signal
  })
}

export function loadOwnedWeekly(owner: Owner, signal: AbortSignal) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/weekly`, adventureWeeklySchema, {
    accountId: owner.accountId,
    signal
  })
}

export function updateAdventureSettings(owner: Owner, patch: AdventureSettingsPatch) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/settings`, empty, {
    json: { accountId: owner.accountId, ...patch }
  })
}

export function updateAdventureCharacters(
  owner: Owner,
  targets: readonly CharacterTarget[],
  patch: Partial<CharacterFlags>
) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/characters`, empty, {
    json: { accountId: owner.accountId, targets, ...patch }
  })
}

export function updateCharacterOrder(owner: Owner, characters: readonly CharacterTarget[]) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/characters/order`, empty, {
    json: { accountId: owner.accountId, characters }
  })
}

export function unlinkAdventure(owner: Owner) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/unlink`, empty, {
    json: { accountId: owner.accountId }
  })
}

export function updateAdventureOrder(accountId: string, adventureIds: readonly string[]) {
  return accountRequest(`${basePath}/order`, empty, { json: { accountId, adventureIds } })
}

export function characterKey({ serverId, characterId }: CharacterTarget): string {
  return `${serverId}/${characterId}`
}
