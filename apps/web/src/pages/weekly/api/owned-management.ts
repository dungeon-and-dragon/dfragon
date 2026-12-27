import { z } from 'zod'
import { accountRequest, type OwnedCharacter, ownedAdventurePath } from '#entities/account'
import { adventureWeeklySchema } from '#entities/adventure-guild'

export {
  type OwnedCharacter,
  type OwnedRoster,
  ownedAdventurePath,
  readOwnedAdventureRoster as loadRoster
} from '#entities/account'

const basePath = '/account/adventures'
const empty = z.undefined()

export type CharacterTarget = Pick<OwnedCharacter, 'serverId' | 'characterId'>
export type CharacterVisibility = OwnedCharacter['visibility']
export type VisibilityChange = CharacterTarget & {
  adventureId: string
  visibility: CharacterVisibility
}
export type Owner = { accountId: string; adventureId: string }

export function loadOwnedWeekly(owner: Owner, signal: AbortSignal) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/weekly`, adventureWeeklySchema, {
    accountId: owner.accountId,
    signal
  })
}

export function updateDefaultVisibility(owner: Owner, defaultVisible: boolean) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/settings`, empty, {
    json: { accountId: owner.accountId, defaultVisible }
  })
}

export function updateAdventureCharacters(
  owner: Owner,
  targets: readonly CharacterTarget[] | 'all',
  visibility: CharacterVisibility
) {
  return accountRequest(`${ownedAdventurePath(owner.adventureId)}/characters`, empty, {
    json: { accountId: owner.accountId, targets, visibility }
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
