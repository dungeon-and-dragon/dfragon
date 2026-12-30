import { delay, http, HttpResponse } from 'msw'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { searchedCharacterRow } from '#pages/character-search/api/character-search.fixture'
import { CHARACTER_SEARCH_URL } from '#pages/character-search/api/character-search.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { pricesFixture } from './prices.fixture'

export const PRICES_URL = API_BASE_URL + '/items/amplify-prices'
const character = searchedCharacterRow({
  serverId: 'cain',
  characterId: 'story-buffer',
  characterName: '캐릭터1'
})
const namesake = searchedCharacterRow({
  serverId: 'prey',
  characterId: 'story-namesake',
  characterName: character.characterName
})
const prefix = searchedCharacterRow({
  serverId: character.serverId,
  characterId: 'story-prefix',
  characterName: '캐릭터12'
})

function searchCharacters(...characters: (typeof character)[]) {
  return http.get(CHARACTER_SEARCH_URL, ({ request }) => {
    const params = new URL(request.url).searchParams
    const server = params.get('serverId')
    const name = params.get('characterName') ?? ''
    const rows = characters.filter(
      (row) => (server === 'all' || server === row.serverId) && row.characterName.startsWith(name)
    )

    return HttpResponse.json({ rows })
  })
}

function detailUrl(row: typeof character) {
  return API_BASE_URL + '/characters/' + row.serverId + '/' + row.characterId
}

function characterDetail(row: typeof character) {
  return http.get(detailUrl(row), () => {
    const detail = storyCharacterDetail('buffer')
    const { characterName, characterId, serverId, serverName } = row

    return HttpResponse.json({
      ...detail,
      character: { ...detail.character, characterName, characterId, serverId, serverName }
    })
  })
}

export const amplifyHandlers = {
  prices: http.get(PRICES_URL, () => HttpResponse.json(pricesFixture)),
  missing: http.get(PRICES_URL, () => {
    const items = pricesFixture.items.map((item) => {
      if (item.itemName === '증폭 보호권') {
        return { ...item, itemId: null, itemRarity: null, unitPrice: null }
      }

      return item
    })

    return HttpResponse.json({ ...pricesFixture, items })
  }),
  loading: http.get(PRICES_URL, async () => {
    await delay('infinite')
  }),
  failure: http.get(PRICES_URL, () => HttpResponse.error()),
  search: searchCharacters(character),
  namesakes: searchCharacters(namesake, character, prefix),
  detailFailure: http.get(detailUrl(character), () => HttpResponse.error()),
  detail: characterDetail(character),
  namesakeDetail: characterDetail(namesake),
  prefixDetail: characterDetail(prefix)
}
