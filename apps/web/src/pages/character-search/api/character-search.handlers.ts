import { http, HttpResponse } from 'msw'
import type { SearchedCharacter } from '#entities/character'
import { API_BASE_URL } from '#shared/api/dfragon-api'

export const CHARACTER_SEARCH_URL = `${API_BASE_URL}/characters`

export function characterSearchHandlers(rows: readonly SearchedCharacter[]) {
  return [
    http.get(CHARACTER_SEARCH_URL, () => HttpResponse.json({ rows })),
    http.get(
      'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
      ({ params }) => {
        const index = rows.findIndex(
          ({ serverId, characterId }) =>
            serverId === params.serverId && characterId === params.characterId
        )

        if (index < 0) {
          return HttpResponse.error()
        }

        return fetch(`./boards/adventure2978/${String(index + 1).padStart(2, '0')}.png`)
      }
    )
  ]
}
