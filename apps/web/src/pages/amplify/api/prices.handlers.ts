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
const DETAIL_URL = API_BASE_URL + '/characters/cain/story-buffer'
export const amplifyHandlers = {
  prices: http.get(PRICES_URL, () => HttpResponse.json(pricesFixture)),
  missing: http.get(PRICES_URL, () => {
    const items = pricesFixture.items.map((item) => {
      if (item.itemName === '증폭 보호권' || item.itemName === '90프로 +7 장비 증폭권') {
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
  search: http.get(CHARACTER_SEARCH_URL, ({ request }) => {
    const params = new URL(request.url).searchParams
    const rows =
      params.get('serverId') === 'cain' && params.get('characterName') === character.characterName
        ? [character]
        : []

    return HttpResponse.json({ rows })
  }),
  detailFailure: http.get(DETAIL_URL, () => HttpResponse.error()),
  detail: http.get(DETAIL_URL, () => {
    const detail = storyCharacterDetail('buffer')

    return HttpResponse.json({
      ...detail,
      character: { ...detail.character, characterName: character.characterName }
    })
  })
}
