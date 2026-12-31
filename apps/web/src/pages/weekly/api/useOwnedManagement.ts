import {
  type QueryClient,
  type QueryKey,
  useQueries,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  AccountRequestError,
  type OwnedAdventure,
  accountErrorMessage,
  readOwnedAdventures,
  useAccountSession
} from '#entities/account'
import {
  type CharacterTarget,
  type CharacterVisibility,
  type VisibilityChange,
  type OwnedRoster,
  characterKey,
  loadOwnedWeekly,
  loadRoster,
  unlinkAdventure,
  updateAdventureCharacters,
  updateAdventureOrder,
  updateCharacterOrder,
  updateDefaultVisibility
} from './owned-management'
import type { RefreshTarget } from './useAdventureRefresh'
import type { AdventureWeekly } from '#entities/adventure-guild'

const listKey = ['owned-adventures'] as const
const MAX_VISIBILITY_TARGETS = 500

function rosterKey(adventureId: string) {
  return ['owned-roster', adventureId] as const
}
function weeklyKey(adventureId: string) {
  return ['owned-weekly', adventureId] as const
}

function isInvalidSelection(error: unknown): boolean {
  return error instanceof AccountRequestError && error.code === 'INVALID_ADVENTURE_SELECTION'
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
  refreshTarget: RefreshTarget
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

  function handleAdventureError(adventureId: string, error: unknown): void {
    handleError(error)
    updateAccess(client, adventureId, error)
  }

  async function reload(queryKey: QueryKey): Promise<void> {
    await client.cancelQueries({ queryKey })
    await client.invalidateQueries({ queryKey }, { throwOnError: true })
  }

  async function read<Result>(
    adventureId: string,
    load: (signal: AbortSignal) => Promise<Result>,
    signal: AbortSignal
  ): Promise<Result> {
    try {
      return await load(signal)
    } catch (error) {
      if (!signal.aborted) {
        handleAdventureError(adventureId, error)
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
    const { adventureId } = adventure
    const rosterQuery = rosters[index]
    const weeklyQuery = weeklies[index]
    const rosterError = rosterQuery?.error
    const weeklyError = weeklyQuery?.error
    const roster = rosterError == null ? rosterQuery?.data : undefined
    const weekly = weeklyError == null ? weeklyQuery?.data : undefined

    return {
      adventure,
      refreshTarget: {
        accountId,
        adventureId,
        onError: (error) => {
          if (client.getQueryState(listKey) !== undefined) {
            handleAdventureError(adventureId, error)
          }
        },
        onComplete: async () => {
          const weeklyQueryKey = weeklyKey(adventureId)
          const rosterQueryKey = rosterKey(adventureId)
          const weeklyReload = reload(weeklyQueryKey)
          const rosterReload = reload(rosterQueryKey)
          await Promise.all([weeklyReload, rosterReload])
          const weeklyState = client.getQueryState<AdventureWeekly>(weeklyQueryKey)
          const rosterState = client.getQueryState(rosterQueryKey)

          if (weeklyState?.isInvalidated !== false || rosterState?.isInvalidated !== false) {
            return undefined
          }

          return weeklyState.data?.characters.length
        }
      },
      roster,
      weekly,
      rosterError,
      weeklyError
    }
  })
}

async function refreshVisibility(
  client: QueryClient,
  adventureId: string,
  saved: ReadonlyMap<string, CharacterVisibility>
): Promise<void> {
  const queryKey = rosterKey(adventureId)
  await client.cancelQueries({ queryKey })
  client.setQueryData<OwnedRoster>(queryKey, (roster) => {
    if (!roster) {
      return roster
    }

    const characters = roster.characters.map((row) => {
      const visibility = saved.get(characterKey(row))

      if (visibility === undefined) {
        return row
      }

      const visible = visibility === 'public'

      return { ...row, visibility, visible }
    })

    return { ...roster, characters }
  })

  const refreshRoster = client.invalidateQueries({ queryKey })
  const weeklyQueryKey = weeklyKey(adventureId)
  const refreshWeekly = client.invalidateQueries({ queryKey: weeklyQueryKey })
  await Promise.all([refreshRoster, refreshWeekly])
}

function visibilityMessage(visible: boolean): string {
  if (visible) {
    return '공개 처리되었습니다.'
  }

  return '비공개 처리되었습니다.'
}

export function useOwnedAdventureActions(accountId: string) {
  const { handleError } = useAccountSession()
  const client = useQueryClient()
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ message: string } | null>(null)

  useEffect(() => {
    if (notice === null) {
      return
    }

    const timer = window.setTimeout(() => setNotice(null), 3000)

    return () => window.clearTimeout(timer)
  }, [notice])

  function showNotice(message: string): void {
    setNotice({ message })
  }

  async function run(action: () => Promise<void>, adventureId?: string): Promise<boolean> {
    if (running.current) {
      return false
    }
    running.current = true
    setPending(true)
    setFailure(null)
    setNotice(null)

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

  function changeDefaultVisibility(adventureId: string, defaultVisible: boolean): Promise<boolean> {
    return run(async () => {
      await updateDefaultVisibility({ accountId, adventureId }, defaultVisible)
      await client.invalidateQueries({ queryKey: listKey })
      showNotice(visibilityMessage(defaultVisible))
    }, adventureId)
  }

  async function saveAdventureVisibility(
    adventureId: string,
    changes: readonly VisibilityChange[]
  ): Promise<void> {
    const batches = Map.groupBy(changes, (change) => change.visibility)
    const saved = new Map<string, CharacterVisibility>()

    try {
      for (const [visibility, batch] of batches) {
        for (let offset = 0; offset < batch.length; offset += MAX_VISIBILITY_TARGETS) {
          const targets = batch
            .slice(offset, offset + MAX_VISIBILITY_TARGETS)
            .map(({ serverId, characterId }) => ({ serverId, characterId }))

          await updateAdventureCharacters({ accountId, adventureId }, targets, visibility)

          for (const target of targets) {
            saved.set(characterKey(target), visibility)
          }
        }
      }
    } catch (error) {
      updateAccess(client, adventureId, error)

      if (saved.size === 0 && isInvalidSelection(error)) {
        const queryKey = rosterKey(adventureId)
        await client.invalidateQueries({ queryKey })
      }

      throw error
    } finally {
      if (saved.size > 0) {
        await refreshVisibility(client, adventureId, saved)
      }
    }
  }

  function saveVisibility(changes: readonly VisibilityChange[]): Promise<boolean> {
    return run(async () => {
      const groups = Map.groupBy(changes, (change) => change.adventureId)

      for (const [adventureId, rows] of groups) {
        await saveAdventureVisibility(adventureId, rows)
      }

      showNotice('캐릭터 상태를 저장했습니다.')
    })
  }

  async function saveOrder(queryKey: QueryKey, update: () => Promise<void>): Promise<void> {
    try {
      await update()
    } catch (error) {
      if (isInvalidSelection(error)) {
        await client.invalidateQueries({ queryKey })
      }

      throw error
    }
    await client.invalidateQueries({ queryKey })
  }

  function changeCharacterOrder(
    adventureId: string,
    characters: readonly CharacterTarget[]
  ): Promise<boolean> {
    // 공개 상태를 저장한 뒤 명단 재조회가 실패하면 이전 명단으로 순서를 보내지 않는다.
    if (client.getQueryState(rosterKey(adventureId))?.status !== 'success') {
      return Promise.resolve(false)
    }

    return run(
      () =>
        saveOrder(rosterKey(adventureId), () =>
          updateCharacterOrder({ accountId, adventureId }, characters)
        ),
      adventureId
    )
  }

  function changeOrder(adventureIds: readonly string[]): Promise<boolean> {
    return run(() => saveOrder(listKey, () => updateAdventureOrder(accountId, adventureIds)))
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
    notice,
    showNotice,
    changeDefaultVisibility,
    saveVisibility,
    changeCharacterOrder,
    changeOrder,
    unlink
  }
}

export type OwnedAdventureActions = ReturnType<typeof useOwnedAdventureActions>
