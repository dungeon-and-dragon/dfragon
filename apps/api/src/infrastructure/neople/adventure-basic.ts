import { type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import type { AdventureNameChecks } from '#application/adventure-guild/ports.js'

export function createNeopleAdventureBasic(
  neople: Pick<NeopleClient, 'character'>
): AdventureNameChecks['fetchBasic'] {
  return async (identity, signal) => {
    try {
      return await neople.character(identity, 'basic', signal)
    } catch (error) {
      if (error instanceof NeopleRequestFailure && error.characterNotFound) {
        return null
      }
      throw error
    }
  }
}
