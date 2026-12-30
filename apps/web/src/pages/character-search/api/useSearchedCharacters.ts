import type { CharacterSearchQuery, SearchedCharacter } from '#entities/character'
import { characterSearchQuery } from '#features/character-search'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

export function useSearchedCharacters(
  query: CharacterSearchQuery
): LoadedResult<readonly SearchedCharacter[]> {
  const { queryKey, queryFn } = characterSearchQuery(query)

  return useLoadedResult(queryKey, queryFn)
}
