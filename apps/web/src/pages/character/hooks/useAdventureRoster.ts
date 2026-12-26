import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useState } from 'react'
import {
  AccountRequestError,
  readOwnedAdventureRoster,
  readOwnedAdventures,
  useAccountSession
} from '#entities/account'
import {
  adventureAffiliationKey,
  type AdventureAffiliation,
  type PublicAdventure,
  requestAdventureAffiliation,
  requestPublicAdventure
} from '#entities/adventure-guild'
import { type CharacterIdentity, isSameCharacter } from '#entities/character'
import { SearchHttpFailure } from '#shared/api/api-error'
import { useRefetchOnRestore } from '#shared/lib/useRefetchOnRestore'

export type RosterCharacter = PublicAdventure['characters'][number]
export type RosterState =
  | { status: 'loading' | 'error' | 'empty' }
  | { status: 'ready'; characters: readonly RosterCharacter[] }

type Access = { affiliation: AdventureAffiliation; ownerId?: string }
type RosterResult = { access: Access; roster: RosterState }

function canOpenRoster(access: Access | undefined): boolean {
  return access?.affiliation.hasVisibleCharacters === true || access?.ownerId !== undefined
}

function isMissingAdventure(error: unknown): boolean {
  return error instanceof SearchHttpFailure && error.code === 'ADVENTURE_NOT_FOUND'
}

function rosterState(
  query: UseQueryResult<Access>,
  access: Access | undefined,
  result: RosterResult | undefined
): RosterState {
  if (query.isError && query.fetchStatus === 'idle') {
    const status = isMissingAdventure(query.error) ? 'empty' : 'error'

    return { status }
  }

  if (result !== undefined && result.access === access) {
    return result.roster
  }

  return { status: 'loading' }
}

export function useAdventureRoster(character: CharacterIdentity, open: boolean) {
  const { account, status: sessionStatus, handleError } = useAccountSession()
  const { serverId, characterId } = character
  const accountId = account?.id
  const [revision, setRevision] = useState(0)
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden')
  const accessQuery = useQuery({
    queryKey: [
      ...adventureAffiliationKey(serverId, characterId),
      'roster',
      accountId,
      sessionStatus,
      revision
    ],
    queryFn: async ({ signal }): Promise<Access> => {
      const affiliation = await requestAdventureAffiliation(serverId, characterId, signal)
      let ownerId: string | undefined

      if (accountId !== undefined) {
        try {
          const { adventures } = await readOwnedAdventures(accountId, signal)
          if (
            adventures.some(
              (item) => item.adventureId === affiliation.adventureId && !item.needsVerification
            )
          ) {
            ownerId = accountId
          }
        } catch (error) {
          signal.throwIfAborted()
          handleError(error)
          if (!affiliation.hasVisibleCharacters) {
            throw error
          }
        }
      }

      signal.throwIfAborted()

      return { affiliation, ownerId }
    },
    enabled: visible,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
    structuralSharing: false
  })
  const access =
    visible &&
    accessQuery.status === 'success' &&
    accessQuery.fetchStatus === 'idle' &&
    !accessQuery.isPlaceholderData
      ? accessQuery.data
      : undefined
  const [rosterResult, setRoster] = useState<RosterResult>()
  const reportAccountError = useEffectEvent(handleError)

  function recheck(): void {
    setRevision((previous) => previous + 1)
  }

  useRefetchOnRestore(recheck)

  useEffect(() => {
    function checkOnReturn(): void {
      if (document.visibilityState === 'visible') {
        setRevision((previous) => previous + 1)
      }
    }

    function checkOnVisibilityChange(): void {
      setVisible(document.visibilityState !== 'hidden')
      checkOnReturn()
    }

    window.addEventListener('focus', checkOnReturn)
    document.addEventListener('visibilitychange', checkOnVisibilityChange)

    return () => {
      window.removeEventListener('focus', checkOnReturn)
      document.removeEventListener('visibilitychange', checkOnVisibilityChange)
    }
  }, [])

  useEffect(() => {
    if (!open || access == null) {
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    readRoster(access, { serverId, characterId }, signal).then(
      (characters) => {
        if (!signal.aborted) {
          const roster: RosterState =
            characters.length === 0 ? { status: 'empty' } : { status: 'ready', characters }
          setRoster({ access, roster })
        }
      },
      (error) => {
        if (!signal.aborted) {
          reportAccountError(error)
          setRoster({ access, roster: { status: 'error' } })
        }
      }
    )

    return () => controller.abort()
  }, [access, serverId, characterId, open])

  const roster = rosterState(accessQuery, access, rosterResult)
  const canOpen = canOpenRoster(access) && roster.status !== 'empty'
  const checking = access === undefined && !accessQuery.isError && canOpenRoster(accessQuery.data)

  return {
    adventureName: access?.affiliation.adventureName,
    canOpen,
    checking,
    roster,
    recheck
  }
}

async function readRoster(
  { affiliation, ownerId }: Access,
  current: CharacterIdentity,
  signal: AbortSignal
): Promise<readonly RosterCharacter[]> {
  const { adventureId, adventureName, hasVisibleCharacters } = affiliation
  if (ownerId !== undefined) {
    try {
      const owned = await readOwnedAdventureRoster({ accountId: ownerId, adventureId }, signal)
      if (
        owned.adventureName !== adventureName ||
        !owned.characters.some((character) => isSameCharacter(character, current))
      ) {
        return []
      }

      return owned.characters
    } catch (error) {
      if (
        !(error instanceof AccountRequestError) ||
        (error.code !== 'OWNED_ADVENTURE_NOT_FOUND' &&
          error.code !== 'ADVENTURE_REVERIFICATION_REQUIRED')
      ) {
        throw error
      }
    }
  }

  if (!hasVisibleCharacters) {
    return []
  }

  try {
    const publicRoster = await requestPublicAdventure(adventureId, signal)

    if (publicRoster.adventureId !== adventureId || publicRoster.adventureName !== adventureName) {
      return []
    }

    return publicRoster.characters
  } catch (error) {
    if (isMissingAdventure(error)) {
      return []
    }

    throw error
  }
}
