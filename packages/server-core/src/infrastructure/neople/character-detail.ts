import { forwardCause } from '@dfragon/lib/error-chain'
import { type NeopleCharacter, type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import { elapsedMs } from '#application/character-detail/index.js'
import type {
  FetchCharacterDetails,
  FetchCharacterSection
} from '#application/character-detail/ports.js'
import {
  characterDetailSections,
  type CharacterDetailSection,
  type CharacterIdentity,
  type CharacterPayload,
  type CharacterPayloads
} from '#domain/character-detail/index.js'
import { CharacterDetailFailure } from '#domain/character-failure.js'

function validateCharacterPayload(
  body: NeopleCharacter,
  identity: CharacterIdentity
): CharacterPayload {
  if (body.characterId !== identity.characterId || body.serverId !== identity.serverId) {
    throw new CharacterDetailFailure('api')
  }

  return body
}

function fetchCharacterSection(neople: Pick<NeopleClient, 'character'>): FetchCharacterSection {
  return async (identity, section, signal) => {
    // ky hands an already aborted request to fetch.
    signal.throwIfAborted()
    const body = await neople.character(identity, section, signal)

    return validateCharacterPayload(body, identity)
  }
}

function neopleCharacterFailure(
  error: unknown,
  requestSignal: AbortSignal
): CharacterDetailFailure {
  if (error instanceof NeopleRequestFailure && error.kind === 'timeout') {
    return new CharacterDetailFailure('timeout')
  }

  if (requestSignal.aborted) {
    return new CharacterDetailFailure('internal')
  }

  if (error instanceof CharacterDetailFailure) {
    return error
  }

  if (error instanceof NeopleRequestFailure) {
    const kind = error.characterNotFound ? 'notFound' : error.kind

    return new CharacterDetailFailure(kind, forwardCause(error))
  }

  return new CharacterDetailFailure('api', { cause: error })
}

export function createNeopleCharacterSection(
  neople: Pick<NeopleClient, 'character'>
): FetchCharacterSection {
  const fetchSection = fetchCharacterSection(neople)

  return async (identity, section, signal) => {
    try {
      return await fetchSection(identity, section, signal)
    } catch (error) {
      throw neopleCharacterFailure(error, signal)
    }
  }
}

export function createNeopleCharacterDetails(
  neople: Pick<NeopleClient, 'character'>
): FetchCharacterDetails {
  const fetchSection = fetchCharacterSection(neople)

  return async (identity, requestSignal, recordStage) => {
    const failureController = new AbortController()
    const signal = AbortSignal.any([requestSignal, failureController.signal])
    const results = {} as CharacterPayloads
    const load = async (section: CharacterDetailSection): Promise<void> => {
      results[section] = await fetchSection(identity, section, signal)
    }
    try {
      // Confirm identity before spending the other ten provider requests.
      const basicStartedAt = performance.now()
      await load('basic')
      recordStage('basic', elapsedMs(basicStartedAt))
      const sections = characterDetailSections.filter((section) => section !== 'basic')
      const sectionsStartedAt = performance.now()
      await Promise.all(sections.map(load))
      recordStage('sections', elapsedMs(sectionsStartedAt))

      return results
    } catch (error) {
      failureController.abort()
      throw neopleCharacterFailure(error, requestSignal)
    }
  }
}
