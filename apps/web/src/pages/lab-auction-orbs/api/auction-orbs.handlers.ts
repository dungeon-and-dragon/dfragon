import { HttpResponse, http } from 'msw'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import type { Orb } from '#pages/lab-auction-orbs/auction-orbs'

const characters = storyRankedCharacters(7).map((character) => ({
  ...character,
  adventureName: '모험단1'
}))
const hard = { content: 'diregie', kind: 'hard' } as const
const special = { content: 'diregie', kind: 'special' } as const
const necklace = [
  { name: '모든 속성 강화', value: 35 },
  { name: '최종 데미지 증가', value: '2%' }
]
const orbs: Orb[] = [
  {
    id: 1,
    name: '제6사도 디레지에 보주',
    slot: 'AMULET',
    role: 'dealer',
    icon: './boards/auction2697/diregie.png',
    sources: [hard, special, { content: 'michaela', kind: 'event' }],
    effect: { id: 'necklace', display: necklace, skillLevel: null }
  },
  {
    id: 2,
    name: '더러운 피를 흘리는 자 보주',
    slot: 'AMULET',
    role: 'buffer',
    icon: './boards/auction2697/blood.png',
    sources: [hard, special],
    effect: { id: 'buffer', display: [{ name: '올스탯', value: 120 }], skillLevel: 1 }
  },
  {
    id: 3,
    name: '붕괴한 광신, 마흐나발 보주',
    slot: 'EARRING',
    role: 'dealer',
    icon: './boards/auction2697/mahnabal.png',
    sources: [hard],
    effect: {
      id: 'earring',
      display: [
        { name: '모든 속성 강화', value: 25 },
        { name: '올스탯', value: 100 }
      ],
      skillLevel: null
    }
  },
  {
    id: 4,
    name: '만개한 불신, 라르고 보주',
    slot: 'EARRING',
    role: 'buffer',
    icon: './boards/auction2697/largo.png',
    sources: [hard],
    effect: { id: 'largo', display: [{ name: '올스탯', value: 250 }], skillLevel: null }
  },
  {
    id: 5,
    name: '정직한 픽툼 보주',
    slot: 'JACKET',
    role: 'dealer',
    icon: null,
    sources: [{ content: 'antienbi', kind: 'normal' }],
    effect: null
  }
]

export const catalogUrl = API_BASE_URL + '/lab/auction-orbs'
export const compareUrl = API_BASE_URL + '/characters/:serverId/:characterId/auction-orbs'
export const auctionHandlers = [
  http.get(catalogUrl, () => HttpResponse.json({ orbs })),
  http.get(API_BASE_URL + '/adventures/:adventureName/characters', () =>
    HttpResponse.json({ adventureName: '모험단1', characters })
  ),
  http.get(compareUrl, ({ params }) => {
    const index = characters.findIndex((character) => character.characterId === params.characterId)
    const { role, fame } = characters[index]
    const results = orbs
      .filter((orb) => orb.role === role && orb.effect)
      .map((orb) => {
        const baseline = 1388832 - index * 613
        const added = [4100, 8200, 21700, 1250, 0, -1400][index] ?? null
        const delta = orb.slot === 'EARRING' ? 0 : added
        const simulated = delta !== null ? baseline + delta : null
        const status = [
          { name: '모든 속성 강화', value: 35 },
          { name: '최종 데미지 증가', value: index === 0 ? '1.5%' : '1%' }
        ]
        const current = index === 2 ? null : { status }
        const fameGain = orb.slot === 'EARRING' ? 0 : [11, 0, 221, 11, 11, 0, 0][index]
        const nextFame = (fame ?? 0) + fameGain

        return {
          id: orb.id,
          effectId: orb.effect?.id,
          current,
          score: { baseline, simulated },
          fame: { baseline: fame, simulated: nextFame }
        }
      })
    const fetchedAt = new Date(Date.now() - 60000 * (index + 1)).toISOString()

    return HttpResponse.json({ role, fetchedAt, results })
  })
]
