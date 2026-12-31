import { http, HttpResponse } from 'msw'
import type { SearchedCharacter } from '#entities/character'
import { API_BASE_URL } from '#shared/api/dfragon-api'

export const CHARACTER_SEARCH_URL = `${API_BASE_URL}/characters`

type StoryCharacter = SearchedCharacter & { portraitNumber?: number }

export function characterSearchHandlers(rows: readonly StoryCharacter[]) {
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

        const number = rows[index].portraitNumber ?? index + 1

        return fetch(`./boards/adventure2978/${String(number).padStart(2, '0')}.png`)
      }
    )
  ]
}
