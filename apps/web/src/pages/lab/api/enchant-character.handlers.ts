import { http, HttpResponse } from 'msw'
import { CHARACTER_SERVER_NAMES } from '#entities/character'
import { ENCHANT_OPTIONS_PATH, type EnchantOptionsResponse } from '#entities/item'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { storySearchedCharacters } from '#pages/character-search/api/character-search.fixture'
import { CHARACTER_SEARCH_URL } from '#pages/character-search/api/character-search.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { ownedCharactersUrl } from '#widgets/verified-adventure/api/verified-adventure.handlers'

const roster = storyRankedCharacters(14).map((character, index) => ({
  ...character,
  visible: index !== 0,
  visibility: index === 0 ? 'removed' : 'public'
}))

function optionCard(itemName: string, itemId: string | null = null) {
  return { itemId, itemName, itemRarity: null, iconPath: null, unitPrice: null, cost: null }
}

const options = {
  slots: [
    {
      slotId: 'WEAPON',
      role: 'buffer',
      tiers: [
        {
          tier: '준종결',
          options: [
            {
              id: 'weapon',
              display: [{ name: '올스탯', value: 100 }],
              skillLevel: null,
              cards: [optionCard('대천사 미카엘 카드')]
            }
          ]
        }
      ]
    },
    {
      slotId: 'JACKET',
      role: 'buffer',
      tiers: [
        {
          tier: '종결',
          options: [
            {
              id: 'jacket',
              display: [{ name: '올스탯', value: 210 }],
              skillLevel: 4,
              cards: [
                optionCard('천해천 버퍼 상의 카드 (힘, 지능, 체력, 정신력 +210)', 'story-jacket')
              ]
            }
          ]
        }
      ]
    },
    {
      slotId: 'SHOULDER',
      role: 'dealer',
      tiers: [
        {
          tier: '종결',
          options: [
            {
              id: 'element',
              display: [{ name: '모든 속성 강화', value: 15 }],
              skillLevel: null,
              cards: [optionCard('합성 선택 보주'), optionCard('합성 모든 속성 카드')]
            },
            {
              id: 'stronger-element',
              display: [{ name: '모든 속성 강화', value: 16 }],
              skillLevel: null,
              cards: [optionCard('합성 상급 선택 보주')]
            }
          ]
        }
      ]
    }
  ],
  slotItems: []
} satisfies EnchantOptionsResponse

export const characterHandlers = [
  http.get(`${API_BASE_URL}${ENCHANT_OPTIONS_PATH}`, () => HttpResponse.json(options)),
  http.get(ownedCharactersUrl, () =>
    HttpResponse.json({ adventureName: '모험단1', characters: roster })
  ),
  http.get(CHARACTER_SEARCH_URL, ({ request }) => {
    const params = new URL(request.url).searchParams
    const server = params.get('serverId')
    const name = params.get('characterName') ?? ''
    const rows = storySearchedCharacters(14).filter(
      (row) => (server === 'all' || server === row.serverId) && row.characterName.startsWith(name)
    )

    return HttpResponse.json({ rows })
  }),
  http.get(`${API_BASE_URL}/characters/:serverId/:characterId`, ({ params }) => {
    const match = roster.find(
      (row) => row.serverId === params.serverId && row.characterId === params.characterId
    )
    if (!match) {
      return new HttpResponse(null, { status: 404 })
    }

    const { serverId, characterId, characterName, role, jobName, jobGrowName } = match
    const detail = storyCharacterDetail(role === 'buffer' ? 'buffer' : 'dealer')

    const reinforceSkill =
      role === 'buffer'
        ? [{ skills: [{ name: '합성 버프', value: characterName === '캐릭터9' ? 3 : 4 }] }]
        : []

    return HttpResponse.json({
      ...detail,
      character: {
        ...detail.character,
        serverId,
        serverName: CHARACTER_SERVER_NAMES[serverId],
        characterId,
        characterName,
        jobName,
        jobGrowName
      },
      equipment: {
        equipment: [
          { slotId: 'WEAPON', enchant: { status: [{ name: '지능', value: 100 }] } },
          {
            slotId: 'JACKET',
            itemId: 'equipped-jacket',
            enchant: { status: [{ name: '힘', value: 210 }], reinforceSkill }
          },
          { slotId: 'SHOULDER', enchant: { status: [{ name: '화속성 강화', value: 15 }] } },
          { slotId: 'TITLE', itemName: '프로스트의 전설 플래티넘[75Lv]' }
        ]
      },
      creature: role === 'dealer' ? { itemName: '운명을 담는 재단사[75Lv]' } : null,
      avatar: [
        {
          slotId: 'AURORA',
          itemId: '6997321d175648e99eb75adf5c8e2625',
          itemName: '초월한 폭풍의 기세'
        }
      ]
    })
  })
]
