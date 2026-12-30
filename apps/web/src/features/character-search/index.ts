import {
  type CharacterSearchQuery,
  candidatesSchema,
  type SearchedCharacter,
  validateSearchQuery
} from '#entities/character'
import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { ALL_CHARACTER_SERVERS } from '#shared/config/server-options'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

const CHARACTER_SEARCH_LIMIT = '20'

async function requestSearchedCharacters(
  query: CharacterSearchQuery,
  signal?: AbortSignal
): Promise<readonly SearchedCharacter[]> {
  validateSearchQuery(query)

  const { rows } = await requestJson(
    '/characters',
    candidatesSchema.refine(
      ({ rows }) =>
        rows.length <= Number(CHARACTER_SEARCH_LIMIT) &&
        (query.serverId === ALL_CHARACTER_SERVERS ||
          rows.every((row) => row.serverId === query.serverId))
    ),
    {
      searchParams: {
        characterName: query.characterName,
        serverId: query.serverId,
        limit: CHARACTER_SEARCH_LIMIT
      },
      signal,
      details: false
    }
  )

  return rows
}

export function characterSearchQuery(query: CharacterSearchQuery, signal?: AbortSignal) {
  return {
    queryKey: ['character-search', query.serverId, query.characterName],
    queryFn: () => requestSearchedCharacters(query, signal)
  }
}
