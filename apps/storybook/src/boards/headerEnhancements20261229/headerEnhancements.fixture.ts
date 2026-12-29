import { HttpResponse, http } from 'msw'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { characterImageUrl, type CharacterDetailView } from '#entities/character'
import { bufferCard, dealerCard } from '#entities/character/api/character-cards.fixture'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import {
  storyBuffSkillWindowCatalog,
  storyCharacterDetail,
  storyHistory,
  storySkillWindowCatalog
} from '#pages/character/api/character.fixture'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'

const dealerDetail = storyCharacterDetail('dealer')
const bufferDetail = storyCharacterDetail('buffer')

export const details = {
  dealer: dealerDetail,
  buffer: bufferDetail
}

export type Role = keyof typeof details

function boardImage(file: string): string {
  return new URL(`./boards/${file}`, window.location.href).href
}

const catalog = oathCatalogFixture.characterDetail
const set = catalog.sets[0]
const oathSetIcon = boardImage('web2811/oath-set.png')
const fairySetIcon = boardImage('web2811/fairy-set.png')
const primordialOathIcon = boardImage('d3308fecafdc.webp')
const mistOathIcon = boardImage('web2811/oath-mist.webp')
const options = set.options.map((option, index) => {
  const icon = boardImage(`web2811/oath-${9 + index}.png`)

  return { ...option, icon }
})

const oathHandler = oathCatalogHandlers.catalog({
  ...catalog,
  sets: [
    { ...set, icon: oathSetIcon, options },
    { setId: 16202, name: '태고의 페어리 서약', icon: fairySetIcon, options: [] }
  ],
  items: [
    { name: '세계를 태우는 용투 서약', rarity: '태초', icon: primordialOathIcon },
    { name: '영겁의 안개 서약', rarity: '에픽', icon: mistOathIcon }
  ]
})

function handlersFor(role: Role) {
  const detail = details[role]
  const { character } = detail
  const portrait = new URL(characterImageUrl(character))
  const adventureId = role === 'dealer' ? '31' : '32'
  const card = role === 'dealer' ? dealerCard : bufferCard
  const affiliation = {
    adventureId,
    adventureName: character.adventureName,
    hasVisibleCharacters: true
  }
  const screen: CharacterDetailView = { ...detail, card }
  const portraitFile = role === 'dealer' ? '01.png' : '02.png'
  const portraitAsset = boardImage(`adventure2978/${portraitFile}`)

  function response(minutes: number) {
    const lastSuccessfulFetchAt = new Date(Date.now() - minutes * 60_000).toISOString()

    return HttpResponse.json({ ...screen, freshness: { lastSuccessfulFetchAt } })
  }

  return [
    http.get(characterUrl(character), () => response(4)),
    http.post(characterUrl(character, '/refresh'), () => response(0)),
    http.get(characterUrl(character, '/history'), () => HttpResponse.json(storyHistory)),
    http.get(`${portrait.origin}${portrait.pathname}`, async () => {
      const image = await fetch(portraitAsset)
      const body = await image.arrayBuffer()

      return HttpResponse.arrayBuffer(body, { headers: { 'Content-Type': 'image/png' } })
    }),
    http.get(
      `/api/public/adventures/by-character/${character.serverId}/${character.characterId}`,
      () => HttpResponse.json(affiliation)
    ),
    http.get(`/api/public/adventures/${adventureId}/characters`, () =>
      HttpResponse.json({ ...affiliation, characters: [{ ...character, role, score: null }] })
    )
  ]
}

export const boardHandlers = [
  todayGradeHandlers.grade(13),
  http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
  oathHandler,
  ...skillWindowHandlers([storySkillWindowCatalog, storyBuffSkillWindowCatalog]),
  ...handlersFor('dealer'),
  ...handlersFor('buffer')
]
