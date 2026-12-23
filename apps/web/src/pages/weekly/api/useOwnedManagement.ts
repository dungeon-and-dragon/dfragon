import { type QueryClient, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import {
  AccountRequestError,
  type OwnedAdventure,
  accountErrorMessage,
  readOwnedAdventures,
  useAccountSession
} from '#entities/account'
import {
  type AdventureSettingsPatch,
  type CharacterFlags,
  type CharacterTarget,
  type OwnedRoster,
  characterKey,
  loadOwnedWeekly,
  loadRoster,
  unlinkAdventure,
  updateAdventureCharacters,
  updateAdventureOrder,
  updateAdventureSettings,
  updateCharacterOrder
} from './owned-management'
import type { AdventureWeekly } from '#entities/adventure-guild'

const listKey = ['owned-adventures'] as const

function rosterKey(adventureId: string) {
  return ['owned-roster', adventureId] as const
}
function weeklyKey(adventureId: string) {
  return ['owned-weekly', adventureId] as const
}

function updateAccess(client: QueryClient, adventureId: string, error: unknown): void {
  if (!(error instanceof AccountRequestError)) {
    return
  }
  const missing = error.code === 'OWNED_ADVENTURE_NOT_FOUND'
  const reverify = error.code === 'ADVENTURE_REVERIFICATION_REQUIRED'
  if (!missing && !reverify) {
    return
  }
  client.setQueryData<readonly OwnedAdventure[]>(listKey, (adventures) => {
    if (missing) {
      return adventures?.filter((adventure) => adventure.adventureId !== adventureId)
    }

    return adventures?.map((adventure) => {
      if (adventure.adventureId === adventureId) {
        return { ...adventure, needsVerification: true }
      }

      return adventure
    })
  })
  client.removeQueries({ queryKey: rosterKey(adventureId) })
  client.removeQueries({ queryKey: weeklyKey(adventureId) })
  client.invalidateQueries({ queryKey: listKey })
}

export function useManagedAdventureList(accountId: string) {
  const { handleError } = useAccountSession()

  return useQuery({
    queryKey: listKey,
    queryFn: async ({ signal }) => {
      try {
        const { adventures } = await readOwnedAdventures(accountId, signal)

        return adventures
      } catch (error) {
        if (!signal.aborted) {
          handleError(error)
        }
        throw error
      }
    }
  })
}

export type AdventureGroup = {
  adventure: OwnedAdventure
  roster?: OwnedRoster
  weekly?: AdventureWeekly
  rosterError: unknown
  weeklyError: unknown
}

export function useManagedGroups(
  accountId: string,
  adventures: readonly OwnedAdventure[]
): AdventureGroup[] {
  const { handleError } = useAccountSession()

  const client = useQueryClient()

  async function read<Result>(
    adventureId: string,
    load: (signal: AbortSignal) => Promise<Result>,
    signal: AbortSignal
  ): Promise<Result> {
    try {
      return await load(signal)
    } catch (error) {
      if (!signal.aborted) {
        handleError(error)
        updateAccess(client, adventureId, error)
      }
      throw error
    }
  }

  const rosters = useQueries({
    queries: adventures.map(({ adventureId, needsVerification }) => ({
      queryKey: rosterKey(adventureId),
      enabled: !needsVerification,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        read(adventureId, (signal) => loadRoster({ accountId, adventureId }, signal), signal)
    }))
  })
  const weeklies = useQueries({
    queries: adventures.map(({ adventureId, needsVerification }) => ({
      queryKey: weeklyKey(adventureId),
      enabled: !needsVerification,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        read(adventureId, (signal) => loadOwnedWeekly({ accountId, adventureId }, signal), signal)
    }))
  })

  return adventures.map((adventure, index) => {
    const rosterQuery = rosters[index]
    const weeklyQuery = weeklies[index]
    const rosterError = rosterQuery?.error
    const weeklyError = weeklyQuery?.error
    const roster = rosterError == null ? rosterQuery?.data : undefined
    const weekly = weeklyError == null ? weeklyQuery?.data : undefined

    return {
      adventure,
      roster,
      weekly,
      rosterError,
      weeklyError
    }
  })
}

export function useOwnedAdventureActions(accountId: string) {
  const { handleError } = useAccountSession()
  const client = useQueryClient()
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function run(action: () => Promise<void>, adventureId?: string): Promise<boolean> {
    if (running.current) {
      return false
    }
    running.current = true
    setPending(true)
    setFailure(null)
    try {
      await action()

      return true
    } catch (error) {
      handleError(error)
      setFailure(accountErrorMessage(error))
      if (adventureId !== undefined) {
        updateAccess(client, adventureId, error)
      }

      return false
    } finally {
      running.current = false
      setPending(false)
    }
  }

  function changeSettings(adventureId: string, patch: AdventureSettingsPatch): Promise<boolean> {
    return run(async () => {
      await updateAdventureSettings({ accountId, adventureId }, patch)
      await client.invalidateQueries({ queryKey: listKey })
    }, adventureId)
  }

  function changeCharacters(
    adventureId: string,
    targets: readonly CharacterTarget[],
    patch: Partial<CharacterFlags>
  ): Promise<boolean> {
    return run(async () => {
      await updateAdventureCharacters({ accountId, adventureId }, targets, patch)
      await client.cancelQueries({ queryKey: rosterKey(adventureId) })
      const keys = new Set(targets.map(characterKey))
      client.setQueryData<OwnedRoster>(rosterKey(adventureId), (roster) => {
        if (roster === undefined) {
          return roster
        }
        const characters = roster.characters.map((row) => {
          if (keys.has(characterKey(row))) {
            return { ...row, ...patch }
          }

          return row
        })

        return { ...roster, characters }
      })
      await Promise.all([
        client.invalidateQueries({ queryKey: rosterKey(adventureId) }),
        client.invalidateQueries({ queryKey: weeklyKey(adventureId) })
      ])
    }, adventureId)
  }

  function changeCharacterOrder(
    adventureId: string,
    characters: readonly CharacterTarget[]
  ): Promise<boolean> {
    return run(async () => {
      const queryKey = rosterKey(adventureId)
      try {
        await updateCharacterOrder({ accountId, adventureId }, characters)
      } catch (error) {
        if (error instanceof AccountRequestError && error.code === 'INVALID_ADVENTURE_SELECTION') {
          await client.invalidateQueries({ queryKey })
        }
        throw error
      }
      await client.invalidateQueries({ queryKey })
    }, adventureId)
  }

  function changeOrder(adventureIds: readonly string[]): Promise<boolean> {
    return run(async () => {
      await updateAdventureOrder(accountId, adventureIds)
      await client.invalidateQueries({ queryKey: listKey })
    })
  }

  function unlink(adventureId: string): Promise<boolean> {
    return run(async () => {
      await unlinkAdventure({ accountId, adventureId })
      client.removeQueries({ queryKey: rosterKey(adventureId) })
      client.removeQueries({ queryKey: weeklyKey(adventureId) })
      await client.invalidateQueries({ queryKey: listKey })
    }, adventureId)
  }

  return {
    pending,
    failure,
    changeSettings,
    changeCharacters,
    changeCharacterOrder,
    changeOrder,
    unlink
  }
}

export type OwnedAdventureActions = ReturnType<typeof useOwnedAdventureActions>
