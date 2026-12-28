import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'

export type ReadAvatar = (identity: CharacterIdentity, signal: AbortSignal) => Promise<unknown>

export type AvatarPrice = number | null | 'error'
export type FetchAvatarPrices = (
  itemIds: readonly string[]
) => Promise<ReadonlyMap<string, AvatarPrice>>
