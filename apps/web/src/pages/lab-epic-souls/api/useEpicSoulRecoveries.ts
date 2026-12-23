import {
  type QueryClient,
  useIsMutating,
  useMutation,
  useQueries,
  useQueryClient
} from '@tanstack/react-query'
import type { CharacterIdentity } from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import { type EpicSouls, epicSoulsSchema } from '#pages/lab-epic-souls/model/epic-soul-recovery'

const RECOVERY_PATH = '/epic-soul-recovery'
const REFRESH_BATCH_SIZE = 6
const STORED_RECOVERY_SCHEMA = epicSoulsSchema.nullable()
const REFRESH_FILTER = { mutationKey: ['lab', 'epic-soul-recovery', 'refresh'], exact: true }

export type EpicSoulRecoveryResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; souls: EpicSouls }>
  | Readonly<{ status: 'missing' }>
  | Readonly<{ status: 'error' }>

function recoveryKey({ serverId, characterId }: CharacterIdentity) {
  return ['character', serverId, characterId, 'epic-soul-recovery'] as const
}

async function refreshRecoveries(
  cache: QueryClient,
  characters: readonly CharacterIdentity[]
): Promise<number> {
  let failed = 0
  for (let start = 0; start < characters.length; start += REFRESH_BATCH_SIZE) {
    const batch = characters.slice(start, start + REFRESH_BATCH_SIZE)
    const settled = await Promise.allSettled(
      batch.map(async (identity) => {
        const souls = await requestCharacterJson(identity, RECOVERY_PATH, epicSoulsSchema, {
          method: 'post'
        })
        const queryKey = recoveryKey(identity)

        await cache.cancelQueries({ queryKey, exact: true })
        cache.setQueryData(queryKey, souls)
      })
    )
    failed += settled.filter((outcome) => outcome.status === 'rejected').length
  }

  return failed
}

export function useEpicSoulRecoveries(
  adventureName: string | null,
  characters: readonly CharacterIdentity[]
) {
  const cache = useQueryClient()
  const queries = characters.map((identity) => ({
    queryKey: recoveryKey(identity),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      requestCharacterJson(identity, RECOVERY_PATH, STORED_RECOVERY_SCHEMA, { signal })
  }))
  const results = useQueries({ queries })
  const refreshInProgress = useIsMutating(REFRESH_FILTER) > 0
  const refresh = useMutation({
    mutationKey: REFRESH_FILTER.mutationKey,
    mutationFn: ({ targets }: { adventureName: string; targets: readonly CharacterIdentity[] }) =>
      refreshRecoveries(cache, targets),
    networkMode: 'always',
    retry: false
  })
  const refreshDisabled =
    characters.length === 0 || refreshInProgress || results.some((result) => result.isFetching)
  const isCurrentAdventure = refresh.variables?.adventureName === adventureName
  const refreshing = isCurrentAdventure && refresh.isPending
  const refreshFailed = isCurrentAdventure ? (refresh.data ?? 0) : 0

  function refreshResults(): void {
    if (adventureName === null || refreshDisabled || cache.isMutating(REFRESH_FILTER)) {
      return
    }

    refresh.mutate({ adventureName, targets: characters })
  }

  function invalidateResults(): void {
    const keys = new Set(
      characters.map(({ serverId, characterId }) => `${serverId}/${characterId}`)
    )
    cache.invalidateQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] === 'character' &&
        queryKey[3] === 'epic-soul-recovery' &&
        keys.has(`${queryKey[1]}/${queryKey[2]}`),
      refetchType: 'none'
    })
  }

  const recoveries = results.map(({ data, isError }): EpicSoulRecoveryResult => {
    if (data === null) {
      return { status: 'missing' }
    }

    if (data !== undefined) {
      return { status: 'success', souls: data }
    }

    if (isError) {
      return { status: 'error' }
    }

    return { status: 'loading' }
  })

  return {
    recoveries,
    refreshDisabled,
    refreshing,
    refreshFailed,
    refreshResults,
    invalidateResults
  }
}
