import {
  type CharacterHistory,
  type CharacterIdentity,
  characterHistorySchema
} from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

export function useCharacterHistory({
  serverId,
  characterId
}: CharacterIdentity): LoadedResult<CharacterHistory> {
  return useLoadedResult(['character', serverId, characterId, 'history'], () =>
    requestCharacterJson({ serverId, characterId }, '/history', characterHistorySchema)
  )
}
