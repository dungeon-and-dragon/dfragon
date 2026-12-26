import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type AdventureActivity,
  type AdventureActivityDay,
  type AdventureActivitySeasonDays,
  adventureActivitySchema,
  adventureActivitySeasonDaysSchema
} from '#entities/adventure-guild'
import { AccountRequestError } from '#entities/account'
import { type AdventureRequest, useAdventureRequest } from './adventure-access'

export type AdventureActivityResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; value: AdventureActivity; previous: boolean }>
  | Readonly<{ status: 'error'; message: string; retry: () => void; invalidSeason: boolean }>

const LOADING = { status: 'loading' } as const
const BACKFILL_POLL_MS = 3000
const SEASON_DAYS_STALE_MS = 5 * 60_000

async function requestAdventureActivity(
  request: AdventureRequest,
  season: number | undefined,
  signal: AbortSignal
): Promise<AdventureActivity> {
  return request('/activity', adventureActivitySchema, {
    searchParams: { ...(season !== undefined && { season: String(season) }) },
    signal
  })
}

async function requestSeasonDays(
  request: AdventureRequest,
  season: number,
  signal: AbortSignal
): Promise<AdventureActivitySeasonDays> {
  return request(`/activity/seasons/${season}/days`, adventureActivitySeasonDaysSchema, { signal })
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
  previous: AdventureActivity['seasons'],
  next: AdventureActivity
): number[] {
  const running = new Set(
    previous.filter(({ backfill }) => backfill?.running === true).map(({ id }) => id)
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
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: seasonActivityKey(adventureName, season),
    queryFn: async ({ signal }) => {
      const activity = await requestAdventureActivity(request, season, signal)
      signal.throwIfAborted()
      const queryKey = seasonsActivityKey(adventureName)
      const previousSeasons = queryClient
        .getQueriesData<AdventureActivity>({ queryKey })
        .flatMap(([, cached]) => cached?.seasons ?? [])
      const finished = finishedBackfills(previousSeasons, activity)

      // 시즌 목록을 함께 갱신해야 다른 응답이 같은 완료를 다시 처리하지 않는다.
      queryClient.setQueriesData<AdventureActivity>({ queryKey }, (cached) => {
        if (cached === undefined) {
          return cached
        }

        return { ...cached, seasons: activity.seasons }
      })

      // 받는 동안 조회한 하루 상세가 비어 있어 완료된 시즌만 다시 받는다.
      for (const seasonId of finished) {
        queryClient.invalidateQueries({
          queryKey: seasonDaysKey(adventureName, seasonId),
          exact: true
        })
      }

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
    const invalidSeason =
      error instanceof AccountRequestError && error.code === 'INVALID_CHARACTER_QUERY'

    return { status: 'error', message, retry: () => refetch(), invalidSeason }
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
    queryFn: ({ signal }) => requestSeasonDays(request, season, signal),
    staleTime: SEASON_DAYS_STALE_MS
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
