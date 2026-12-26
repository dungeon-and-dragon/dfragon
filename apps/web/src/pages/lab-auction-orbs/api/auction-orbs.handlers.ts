import { HttpResponse, http } from 'msw'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { ownedCharactersUrl } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import type { Orb } from '#pages/lab-auction-orbs/auction-orbs'

const characters = storyRankedCharacters(10).map((character, index) => ({
  ...character,
  adventureName: index < 7 ? '모험단1' : '모험단2'
}))
const hard = { content: 'diregie', kind: 'hard' } as const
const special = { content: 'diregie', kind: 'special' } as const
const antienbiNormal = { content: 'antienbi', kind: 'normal' } as const
const antienbiSpecial = { content: 'antienbi', kind: 'special' } as const
const necklace = [
  { name: '모든 속성 강화', value: 35 },
  { name: '최종 데미지 증가', value: '2%' }
]
export const storyOrbs: Orb[] = [
  {
    id: 1,
    name: '제6사도 디레지에 보주',
    slot: 'AMULET',
    role: 'dealer',
    icon: './boards/auction2697/diregie.png',
    sources: [hard, special, { content: 'michaela', kind: 'event' }],
    unitPrice: 19_300_000,
    effect: { id: 'necklace', display: necklace, skillLevel: null }
  },
  {
    id: 2,
    name: '더러운 피를 흘리는 자 보주',
    slot: 'AMULET',
    role: 'buffer',
    icon: './boards/auction2697/blood.png',
    sources: [hard, special],
    unitPrice: 16_400_000,
    effect: { id: 'buffer', display: [{ name: '올스탯', value: 120 }], skillLevel: 1 }
  },
  {
    id: 3,
    name: '붕괴한 광신, 마흐나발 보주',
    slot: 'EARRING',
    role: 'dealer',
    icon: './boards/auction2697/mahnabal.png',
    sources: [hard],
    unitPrice: 7_000_000,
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
    unitPrice: 10_500_000,
    effect: { id: 'largo', display: [{ name: '올스탯', value: 250 }], skillLevel: null }
  },
  {
    id: 5,
    name: '정직한 픽툼 보주',
    slot: 'JACKET',
    role: 'dealer',
    icon: './boards/auction2697/pictum.png',
    sources: [antienbiNormal],
    unitPrice: 2_500_000,
    effect: {
      id: 'pictum',
      display: [
        { name: '최종 데미지 증가', value: '2%' },
        { name: '공격력', value: 110 },
        { name: '올스탯', value: 90 }
      ],
      skillLevel: null
    }
  },
  {
    id: 6,
    name: '눈물짓는 블리스 보주',
    slot: 'JACKET',
    role: 'buffer',
    icon: './boards/auction2697/bliss.png',
    sources: [antienbiNormal],
    unitPrice: 1_000_000,
    effect: { id: 'bliss', display: [{ name: '올스탯', value: 125 }], skillLevel: 4 }
  },
  {
    id: 7,
    name: '자유로운 이카 보주',
    slot: 'SUPPORT',
    role: 'buffer',
    icon: './boards/auction2697/ika.png',
    sources: [antienbiNormal],
    unitPrice: 19_300_000,
    effect: { id: 'ika', display: [{ name: '올스탯', value: 200 }], skillLevel: null }
  },
  {
    id: 8,
    name: '종말의 칼날 로페즈 보주',
    slot: 'JACKET',
    role: 'dealer',
    icon: './boards/auction2697/lopez.png',
    sources: [antienbiSpecial],
    unitPrice: 145_888_888,
    effect: {
      id: 'lopez',
      display: [
        { name: '올스탯', value: 90 },
        { name: '공격력', value: 110 },
        { name: '최종 데미지 증가', value: '3%' }
      ],
      skillLevel: null
    }
  },
  {
    id: 9,
    name: '신실한 소코르스 보주',
    slot: 'JACKET',
    role: 'buffer',
    icon: './boards/auction2697/sokors.png',
    sources: [antienbiSpecial],
    unitPrice: 70_000_000,
    effect: { id: 'sokors', display: [{ name: '올스탯', value: 210 }], skillLevel: null }
  }
]

function comparisonOf(orb: Orb, effectId: string, fame: number | null, index: number) {
  const baseline = 1388832 - index * 613
  const added = [4100, 8200, 21700, 1250, 0, -1400][index] ?? null
  const delta = orb.slot === 'EARRING' ? 0 : added
  const simulated = delta !== null ? baseline + delta : null
  const source = 'legacy_fusion_policy_a'
  const score =
    index === 1 && simulated !== null
      ? {
          baseline: null,
          simulated: null,
          baselineApproximate: { value: baseline, source },
          simulatedApproximate: { value: simulated, source }
        }
      : { baseline, simulated }
  const status = [
    { name: '모든 속성 강화', value: 35 },
    { name: '최종 데미지 증가', value: index === 0 ? '1.5%' : '1%' }
  ]
  const current = index === 2 ? null : { status }
  const fameGain = orb.slot === 'EARRING' ? 0 : [11, 0, 221, 11, 11, 0, 0][index]
  const nextFame = (fame ?? 0) + fameGain

  return { id: orb.id, effectId, current, score, fame: { baseline: fame, simulated: nextFame } }
}

export const catalogUrl = API_BASE_URL + '/lab/auction-orbs'
export const compareUrl = API_BASE_URL + '/characters/auction-orbs'
export const auctionHandlers = [
  http.get(catalogUrl, () => HttpResponse.json({ orbs: storyOrbs })),
  http.get(ownedCharactersUrl, ({ params }) => {
    const adventureName = params.adventureId === '32' ? '모험단2' : '모험단1'
    const roster = characters.filter((character) => character.adventureName === adventureName)

    return HttpResponse.json({ adventureName, characters: roster })
  }),
  http.post(compareUrl, async ({ request }) => {
    const query = new URL(request.url).searchParams
    const [orbId, ...duplicates] = query.getAll('orbId')
    const content = query.get('content')
    const orb = storyOrbs.find(
      (item) =>
        String(item.id) === orbId && item.sources.some((source) => source.content === content)
    )
    const effect = orb?.effect
    if (duplicates.length > 0 || orb === undefined || effect == null) {
      return HttpResponse.json({ error: { code: 'INVALID_SIMULATION_REQUEST' } }, { status: 400 })
    }

    const identities = (await request.json()) as { serverId: string; characterId: string }[]
    const comparisons = identities.map(({ serverId, characterId }) => {
      const position = characters.findIndex(
        (character) => character.characterId === characterId && character.serverId === serverId
      )
      if (position < 0) {
        return { serverId, characterId, comparison: null }
      }

      const { role, fame } = characters[position]
      const index = position % 7
      const results = orb.role === role ? [comparisonOf(orb, effect.id, fame, index)] : []
      const fetchedAt = new Date(Date.now() - 60000 * (index + 1)).toISOString()

      return { serverId, characterId, comparison: { role, fetchedAt, results } }
    })

    return HttpResponse.json({ comparisons })
  })
]
