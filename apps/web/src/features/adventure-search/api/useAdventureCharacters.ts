import { useQuery } from '@tanstack/react-query'
import { type AdventureCharacters, adventureCharactersSchema } from '#entities/adventure-guild'
import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import { useRefetchOnRestore } from '#shared/lib/useRefetchOnRestore'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

export function useAdventureCharacters(adventureName: string): LoadedResult<AdventureCharacters>
export function useAdventureCharacters(
  adventureName: string | null
): LoadedResult<AdventureCharacters> | null
export function useAdventureCharacters(
  adventureName: string | null
): LoadedResult<AdventureCharacters> | null {
  const { data, error, fetchStatus, refetch } = useQuery({
    queryKey: ['adventure', adventureName, 'characters'],
    queryFn: ({ signal }) =>
      requestJson(
        `/adventures/${encodeURIComponent(adventureName ?? '')}/characters`,
        adventureCharactersSchema,
        { signal }
      ),
    enabled: adventureName !== null,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })
  useRefetchOnRestore(() => {
    if (adventureName !== null) {
      refetch()
    }
  })

  if (adventureName === null) {
    return null
  }

  if (fetchStatus !== 'idle') {
    return { status: 'loading' }
  }

  if (error !== null) {
    const message = error instanceof Error ? error.message : String(error)

    return { status: 'error', message }
  }

  if (data !== undefined) {
    return { status: 'success', value: data }
  }

  return { status: 'loading' }
}
