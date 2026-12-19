import {
  keepPreviousData,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import {
  type ActivitySeason,
  type AdventureActivity,
  type AdventureActivityDay,
  type AdventureActivitySeasonDays,
  activitySeasonSchema,
  adventureActivitySchema,
  adventureActivitySeasonDaysSchema
} from '#entities/adventure-guild'
import { requestAdventureJson } from './adventure-request'

export type AdventureActivityResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; value: AdventureActivity; previous: boolean }>
  | Readonly<{ status: 'error'; message: string }>

const LOADING = { status: 'loading' } as const
const BACKFILL_POLL_MS = 3000

async function requestAdventureActivity(
  adventureName: string,
  season: number | undefined,
  signal: AbortSignal
): Promise<AdventureActivity> {
  return requestAdventureJson(adventureName, '/activity', adventureActivitySchema, {
    searchParams: { ...(season !== undefined && { season: String(season) }) },
    signal
  })
}

async function requestSeasonDays(
  adventureName: string,
  season: number
): Promise<AdventureActivitySeasonDays> {
  return requestAdventureJson(
    adventureName,
    `/activity/seasons/${season}/days`,
    adventureActivitySeasonDaysSchema
  )
}

async function requestSeasonBackfill(
  adventureName: string,
  season: number
): Promise<ActivitySeason> {
  return requestAdventureJson(
    adventureName,
    `/activity/seasons/${season}/backfill`,
    activitySeasonSchema,
    { method: 'post' }
  )
}

function activityKey(adventureName: string) {
  return ['adventure', adventureName, 'activity'] as const
}

function seasonsActivityKey(adventureName: string) {
  return [...activityKey(adventureName), 'seasons'] as const
}

function seasonActivityKey(adventureName: string, season: number | undefined) {
  const seasonKey = season ?? null

  return [...seasonsActivityKey(adventureName), seasonKey] as const
}

function seasonDaysKey(adventureName: string, season: number) {
  return [...activityKey(adventureName), 'days', season] as const
}

function backfillRunning({ seasons }: AdventureActivity): boolean {
  return seasons.some(({ backfill }) => backfill?.running === true)
}

function finishedBackfills(
  previous: AdventureActivity | undefined,
  next: AdventureActivity
): number[] {
  const running = new Set(
    previous?.seasons.filter(({ backfill }) => backfill?.running === true).map(({ id }) => id)
  )

  return next.seasons
    .filter(({ id, backfill }) => running.has(id) && backfill?.running !== true)
    .map(({ id }) => id)
}

// 시즌을 바꾸는 동안 시즌 목록을 계속 그리도록 새 시즌을 받기 전까지 앞서 받은 응답을 previous로 돌려준다.
export function useAdventureActivity(
  adventureName: string,
  season: number | undefined
): AdventureActivityResult {
  const queryClient = useQueryClient()
  const { data, error, isPlaceholderData } = useQuery({
    queryKey: seasonActivityKey(adventureName, season),
    queryFn: async ({ signal }) => {
      const activity = await requestAdventureActivity(adventureName, season, signal)
      signal.throwIfAborted()
      const currentQuery = queryClient.getQueryCache().find({
        queryKey: seasonActivityKey(adventureName, season),
        exact: true
      })

      // 받는 동안 받은 시즌 하루 상세는 비어 있으므로, 받기가 끝난 응답에서 한 번만 다시 받는다.
      const previous = queryClient.getQueryData<AdventureActivity>(
        seasonActivityKey(adventureName, season)
      )
      for (const finished of finishedBackfills(previous, activity)) {
        queryClient.invalidateQueries({ queryKey: seasonDaysKey(adventureName, finished) })
      }

      // 진행 조회는 고른 시즌만 하므로, 받는 동안 열었던 다른 시즌 캐시에는 옛 받기 상태가 남는다.
      // 새 응답의 시즌 목록을 다른 캐시에도 넣어 시즌을 바꿀 때 이전 진행 상태로 돌아가지 않게 한다.
      queryClient.setQueriesData<AdventureActivity>(
        {
          queryKey: seasonsActivityKey(adventureName),
          predicate: (query) => query !== currentQuery
        },
        (cached) => {
          if (cached === undefined) {
            return cached
          }

          return { ...cached, seasons: activity.seasons }
        }
      )

      return activity
    },
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => {
      if (state.data !== undefined && backfillRunning(state.data)) {
        return BACKFILL_POLL_MS
      }

      return false
    }
  })
  if (data !== undefined) {
    return { status: 'success', value: data, previous: isPlaceholderData }
  }

  if (error != null) {
    const message = error instanceof Error ? error.message : String(error)

    return { status: 'error', message }
  }

  return LOADING
}

// 받기 요청이 돌려준 시즌 상태를 받아 둔 모든 시즌 응답에 바로 넣어, 받는 중이면 다음 조회를 기다리지 않고 진행 조회를 시작한다.
// 받는 중에 받아 둔 다른 시즌으로 바꿔도 그 응답이 받는 중을 알아야 진행 조회가 이어진다.
export function useBackfillAdventureSeason(adventureName: string): {
  start: (seasonId: number) => void
  pendingSeasons: readonly number[]
} {
  const queryClient = useQueryClient()
  const mutationKey = [...activityKey(adventureName), 'backfill'] as const
  const pending = { mutationKey, status: 'pending' } as const
  const pendingSeasons = useMutationState({
    filters: pending,
    select: ({ state }) => state.variables
  }).filter((value): value is number => typeof value === 'number')
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: (seasonId: number) => requestSeasonBackfill(adventureName, seasonId),
    async onSuccess(updated: ActivitySeason) {
      const filters = { queryKey: seasonsActivityKey(adventureName) }
      const overlapped = queryClient.isFetching(filters) > 0
      if (overlapped) {
        // 받기를 시작하기 전에 읽은 응답이 새 진행 상태를 덮어쓰지 않도록 다시 읽는다.
        await queryClient.cancelQueries(filters)
      }

      queryClient.setQueriesData<AdventureActivity>(filters, (activity) => {
        if (activity === undefined) {
          return activity
        }

        const seasons = activity.seasons.map((entry) => (entry.id === updated.id ? updated : entry))

        return { ...activity, seasons }
      })
      if (overlapped || updated.backfill?.running !== true) {
        await queryClient.invalidateQueries(filters)
      }
    }
  })

  function start(seasonId: number): void {
    if (
      !queryClient.isMutating({
        ...pending,
        predicate: ({ state }) => state.variables === seasonId
      })
    ) {
      mutate(seasonId)
    }
  }

  return { start, pendingSeasons }
}

export type AdventureActivitySeasonDaysResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; value: readonly AdventureActivityDay[] }>
  | Readonly<{ status: 'error'; message: string }>

export function useAdventureActivitySeasonDays(
  adventureName: string,
  season: number
): AdventureActivitySeasonDaysResult {
  const { data, error } = useQuery({
    queryKey: seasonDaysKey(adventureName, season),
    queryFn: () => requestSeasonDays(adventureName, season)
  })
  if (data !== undefined) {
    return { status: 'success', value: data.days }
  }

  if (error != null) {
    const message = error instanceof Error ? error.message : String(error)

    return { status: 'error', message }
  }

  return LOADING
}
