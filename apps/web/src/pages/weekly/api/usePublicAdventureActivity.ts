import { useQuery } from '@tanstack/react-query'
import { adventureActivitySchema } from '#entities/adventure-guild'
import { SearchHttpFailure } from '#shared/api/api-error'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'
import type { AdventureActivityResult } from './useAdventureActivity'

const request = createJsonRequest(dfragonHttp, API_BASE_URL)

export function usePublicAdventureActivity(
  adventureId: string,
  season: number | undefined
): AdventureActivityResult {
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: ['lab', 'public-adventure-activity', adventureId, season ?? null],
    queryFn: ({ signal }) => {
      const path = `/public/adventures/${encodeURIComponent(adventureId)}/activity`
      const searchParams = season !== undefined ? { season: `${season}` } : undefined

      return request(path, adventureActivitySchema, {
        searchParams,
        signal,
        plainNotFoundCode: 'ADVENTURE_NOT_FOUND'
      })
    },
    gcTime: 0,
    staleTime: 0,
    placeholderData: (previous, query) => {
      if (query?.queryKey[2] === adventureId) {
        return previous
      }

      return undefined
    }
  })

  if (data !== undefined) {
    return { status: 'success', value: data, previous: isPlaceholderData }
  }

  if (error !== null) {
    const invalidSeason =
      error instanceof SearchHttpFailure && error.code === 'INVALID_SEARCH_QUERY'

    return { status: 'error', message: error.message, retry: () => refetch(), invalidSeason }
  }

  return { status: 'loading' }
}
