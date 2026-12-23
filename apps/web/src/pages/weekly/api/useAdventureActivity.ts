import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type AdventureActivity,
  type AdventureActivityDay,
  type AdventureActivitySeasonDays,
  adventureActivitySchema,
  adventureActivitySeasonDaysSchema
} from '#entities/adventure-guild'
import { useAdventureRequest } from './adventure-access'
import type { requestAdventureJson } from './adventure-request'

export type AdventureActivityResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; value: AdventureActivity; previous: boolean }>
  | Readonly<{ status: 'error'; message: string }>

const LOADING = { status: 'loading' } as const
const BACKFILL_POLL_MS = 3000

async function requestAdventureActivity(
  request: typeof requestAdventureJson,
  adventureName: string,
  season: number | undefined,
  signal: AbortSignal
): Promise<AdventureActivity> {
  return request(adventureName, '/activity', adventureActivitySchema, {
    searchParams: { ...(season !== undefined && { season: String(season) }) },
    signal
  })
}

async function requestSeasonDays(
  request: typeof requestAdventureJson,
  adventureName: string,
  season: number,
  signal: AbortSignal
): Promise<AdventureActivitySeasonDays> {
  return request(
    adventureName,
    `/activity/seasons/${season}/days`,
    adventureActivitySeasonDaysSchema,
    { signal }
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
  const request = useAdventureRequest()
  const queryClient = useQueryClient()
  const { data, error, isPlaceholderData } = useQuery({
    queryKey: seasonActivityKey(adventureName, season),
    queryFn: async ({ signal }) => {
      const activity = await requestAdventureActivity(request, adventureName, season, signal)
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

export type AdventureActivitySeasonDaysResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; value: readonly AdventureActivityDay[] }>
  | Readonly<{ status: 'error'; message: string }>

export function useAdventureActivitySeasonDays(
  adventureName: string,
  season: number
): AdventureActivitySeasonDaysResult {
  const request = useAdventureRequest()
  const { data, error } = useQuery({
    queryKey: seasonDaysKey(adventureName, season),
    queryFn: ({ signal }) => requestSeasonDays(request, adventureName, season, signal)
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
