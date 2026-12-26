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
  type AdventureSettingsPatch,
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

  function changeSettings(adventureId: string, patch: AdventureSettingsPatch): Promise<boolean> {
    return run(async () => {
      await updateAdventureSettings({ accountId, adventureId }, patch)
      await client.invalidateQueries({ queryKey: listKey })

      if (patch.defaultVisible !== undefined) {
        const message = visibilityMessage(patch.defaultVisible)
        setNotice({ message })
      }
    }, adventureId)
  }

  function changeCharacter(
    adventureId: string,
    target: CharacterTarget,
    visible: boolean
  ): Promise<boolean> {
    return run(async () => {
      await applyCharacterVisibility(adventureId, [target], visible)
      const message = visibilityMessage(visible)
      setNotice({ message })
    }, adventureId)
  }

  async function applyCharacterVisibility(
    adventureId: string,
    targets: readonly CharacterTarget[],
    visible: boolean
  ): Promise<void> {
    await updateAdventureCharacters({ accountId, adventureId }, targets, visible)
    await client.cancelQueries({ queryKey: rosterKey(adventureId) })
    const keys = new Set(targets.map(characterKey))
    client.setQueryData<OwnedRoster>(rosterKey(adventureId), (roster) => {
      if (roster === undefined) {
        return roster
      }
      const characters = roster.characters.map((row) => {
        if (keys.has(characterKey(row))) {
          return { ...row, visible }
        }

        return row
      })

      return { ...roster, characters }
    })
    await client.invalidateQueries({ queryKey: rosterKey(adventureId) })
  }

  async function changeCharactersBatch(
    batches: readonly { adventureId: string; targets: readonly CharacterTarget[] }[],
    visible: boolean
  ): Promise<boolean> {
    const active = batches.filter((batch) => batch.targets.length > 0)

    if (active.length === 0) {
      return true
    }

    let partialFailure = false
    const succeeded = await run(async () => {
      let succeededCount = 0
      let failedCount = 0
      let firstError: unknown = null

      for (let index = 0; index < active.length; index += 1) {
        const batch = active[index]!

        try {
          await applyCharacterVisibility(batch.adventureId, batch.targets, visible)
          succeededCount += 1
        } catch (error) {
          failedCount += 1

          if (firstError === null) {
            firstError = error
          }

          handleError(error)
          updateAccess(client, batch.adventureId, error)

          if (error instanceof AccountRequestError && error.status === 401) {
            failedCount += active.length - index - 1
            break
          }
        }
      }

      if (failedCount > 0) {
        if (succeededCount === 0) {
          throw firstError
        }

        partialFailure = true
        setFailure(
          `${succeededCount}개 모험단은 반영했고 ${failedCount}개 모험단은 처리하지 못했습니다.`
        )
      }
    })

    if (!succeeded || partialFailure) {
      return false
    }

    const count = active.reduce((sum, batch) => sum + batch.targets.length, 0)
    const message = `${count}명 ${visibilityMessage(visible)}`
    setNotice({ message })

    return true
  }

  async function saveOrder(queryKey: QueryKey, update: () => Promise<void>): Promise<void> {
    try {
      await update()
    } catch (error) {
      if (error instanceof AccountRequestError && error.code === 'INVALID_ADVENTURE_SELECTION') {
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
    changeSettings,
    changeCharacter,
    changeCharactersBatch,
    changeCharacterOrder,
    changeOrder,
    unlink
  }
}

export type OwnedAdventureActions = ReturnType<typeof useOwnedAdventureActions>
