import { forwardCause } from '@dfragon/lib/error-chain'
import { type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import type { EpicSoulRecoveryDependencies } from '#application/epic-soul-recovery/index.js'

export function createNeopleEpicSoulEquipment(
  neople: Pick<NeopleClient, 'character'>
): EpicSoulRecoveryDependencies['fetch'] {
  return async (identity, signal) => {
    try {
      signal.throwIfAborted()
      const body = await neople.character(identity, 'equipment', signal)
      if (
        body.characterId !== identity.characterId ||
        body.serverId !== identity.serverId ||
        (body.equipment !== null && !Array.isArray(body.equipment))
      ) {
        throw new CharacterDetailFailure('api')
      }

      return body
    } catch (error) {
      if (error instanceof NeopleRequestFailure && error.kind === 'timeout') {
        throw new CharacterDetailFailure('timeout')
      }

      if (signal.aborted) {
        throw new CharacterDetailFailure('internal')
      }

      if (error instanceof CharacterDetailFailure) {
        throw error
      }

      if (error instanceof NeopleRequestFailure) {
        const kind = error.characterNotFound ? 'notFound' : error.kind
        throw new CharacterDetailFailure(kind, forwardCause(error))
      }

      throw new CharacterDetailFailure('api', { cause: error })
    }
  }
}
