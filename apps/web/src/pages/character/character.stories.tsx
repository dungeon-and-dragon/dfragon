import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { publicRefreshHandlers } from '#pages/weekly/api/adventure.handlers'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { HttpResponse, http } from 'msw'
import {
  characterImageUrl,
  type CharacterDetailView,
  type CharacterHistory
} from '#entities/character'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { simulatorStoryHandlers } from '#pages/character-simulator/api/simulation.handlers'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import {
  storyCharacterDetail,
  storyElementGains,
  storyHistory,
  storySingleHistory
} from './api/character.fixture'
import { characterDetailHandlers, characterDetailLoadingHandlers } from './api/character.handlers'
import { CharacterDetailPage } from './CharacterDetailPage'
import type { CharacterTab } from './character-tabs'

const meta = {
  component: CharacterDetailPage,
  title: 'Screens/캐릭터 상세',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function oathImage(file: string): string {
  return new URL(`./boards/${file}`, window.location.href).href
}

const oathCatalog = oathCatalogFixture.characterDetail
const oathSet = oathCatalog.sets[0]
const options = oathSet.options.map((option, index) => ({
  ...option,
  icon: oathImage(`web2811/oath-${9 + index}.png`)
}))
const storyOathCatalog = {
  ...oathCatalog,
  sets: [
    { ...oathSet, icon: oathImage('web2811/oath-set.png'), options },
    {
      setId: 16202,
      name: '태고의 페어리 서약',
      icon: oathImage('web2811/fairy-set.png'),
      options: []
    }
  ],
  items: [
    { name: '세계를 태우는 용투 서약', rarity: '태초', icon: oathImage('d3308fecafdc.webp') },
    { name: '영겁의 안개 서약', rarity: '에픽', icon: oathImage('web2811/oath-mist.webp') }
  ]
}

const avatarPrices = [12_800_000, 24_500_000, null, 3_900_000, 'error', 7_600_000] as const

const portraitFiles: Record<string, string> = {
  '마법사(여)': '02.png',
  '귀검사(여)': '04.png',
  '프리스트(남)': '05.png',
  아처: '08.png',
  '프리스트(여)': '15.png'
}

function tabStory(
  tab: CharacterTab,
  detail = storyCharacterDetail('dealer'),
  history: CharacterHistory = storyHistory
): Story {
  const { character } = detail
  const portrait = new URL(characterImageUrl(character))
  const affiliation = {
    adventureId: '31',
    adventureName: character.adventureName,
    hasVisibleCharacters: true
  }
  const characters = [
    { ...character, role: detail.card?.role ?? null, score: null },
    ...storyRankedCharacters(12)
  ]

  const msw = [
    ...characterDetailHandlers(detail, history),
    ...publicRefreshHandlers,
    http.get(characterUrl(character, '/avatar-prices'), ({ request }) => {
      const itemIds = new URL(request.url).searchParams.get('itemIds')?.split(',') ?? []
      const prices = Object.fromEntries(
        itemIds.map((id, index) => [id, avatarPrices[index % avatarPrices.length]])
      )

      return HttpResponse.json({ prices })
    }),
    http.get(`${portrait.origin}${portrait.pathname}`, async () => {
      const file = portraitFiles[character.jobName ?? ''] ?? '01.png'
      const url = new URL(`./boards/adventure2978/${file}`, window.location.href)
      const image = await fetch(url)

      return HttpResponse.arrayBuffer(await image.arrayBuffer(), {
        headers: { 'Content-Type': 'image/png' }
      })
    }),
    oathCatalogHandlers.catalog(storyOathCatalog),
    ...simulatorStoryHandlers.calculated(detail),
    http.get(
      `${API_BASE_URL}/public/adventures/by-character/${character.serverId}/${character.characterId}`,
      () => HttpResponse.json(affiliation)
    ),
    http.get(`${API_BASE_URL}/public/adventures/31/weekly`, () =>
      HttpResponse.json({
        ...affiliation,
        clearNames: [],
        characters: characters.map((row) => ({ ...row, weeklyClears: [], setupWarnings: [] }))
      })
    )
  ]

  return {
    parameters: { msw },
    render: () => (
      <StoryRoute path={`/c/${character.serverId}/${character.characterId}?tab=${tab}`} />
    )
  }
}

export const 장비: Story = { ...tabStory('equipment'), tags: ['ui-example-equipment'] }

const BUFF_BUTTON_NAME = /^버프 강화 /

export const 버프강화: Story = {
  ...장비,
  tags: ['ui-example-character-buff'],
  play: async ({ canvas, userEvent }) => {
    const button = await canvas.findByRole('button', { name: BUFF_BUTTON_NAME })
    await userEvent.click(button)
  }
}

function partialOathDetail(): CharacterDetailView {
  const detail = storyCharacterDetail('dealer')
  const { oath } = detail

  if (oath?.info == null) {
    return detail
  }

  const upgrade = oath.info.oathUpgrade
  const status = [
    { key: '스킬 쿨타임 감소', value: '22.1%' },
    { key: '모험가 명성', value: 2400 },
    { key: '버프력', value: 4800 },
    { key: '특수 오브젝트 데미지', value: '12%' },
    { key: '최종 데미지 증가', value: '12.5%' },
    { key: '공격속도', value: '8%' },
    { key: '캐스트속도', value: '8%' },
    { key: '이동속도', value: '8%' }
  ]
  const options = upgrade?.options.slice(0, 6)
  const oathUpgrade = options != null ? { status, options } : null
  const info = { ...oath.info, oathUpgrade }
  const crystal = oath.crystal.slice(0, 7)

  return { ...detail, oath: { ...oath, info, crystal } }
}

export const 장비서약빈칸: Story = tabStory('equipment', partialOathDetail())

export const 스킬: Story = tabStory('skill')

export const 아바타: Story = tabStory('avatar')

export const 장비버퍼: Story = tabStory('equipment', storyCharacterDetail('buffer'))

const STORY_BUFF_SCORE = 102500

function storyCombat(
  crit: { physical: number | null; magical: number | null },
  cooldown: number,
  speeds: [number, number?, number?][],
  reduction = cooldown,
  recovery = 0
) {
  const [attack, casting, move] = speeds.map(([value, normal = null, awakening = null]) => ({
    value,
    normal,
    awakening
  }))

  return {
    crit,
    cooldown: { value: cooldown, reduction, recovery, purify: null, corrupt: null },
    speeds: { attack, casting, move }
  }
}

function statusStory(
  role: 'dealer' | 'buffer',
  statusAnalysis: CharacterDetailView['statusAnalysis'],
  job: Partial<CharacterDetailView['character']> = {},
  values: Record<string, number> = {}
): Story {
  const detail = storyCharacterDetail(role)

  if (role === 'buffer') {
    detail.card = {
      role,
      score: {
        calculator: 'buff',
        value: STORY_BUFF_SCORE,
        skipped: null,
        approximate: null,
        versions: { package: 'story', rulesRev: 'story', bundleId: 'story' }
      }
    }
  }

  const status = detail.status.status.map(({ name, value }) => {
    const statValue = name != null ? (values[name] ?? value) : value

    return { name, value: statValue }
  })

  return tabStory('status', {
    ...detail,
    character: { ...detail.character, ...job },
    status: { ...detail.status, status },
    statusAnalysis
  })
}

const dealerCombat = storyCombat({ physical: 105.5, magical: 67.5 }, 46.1, [
  [157, 172.4, 224.8],
  [140.5, 155.9, 208.3],
  [172, 187.4, 239.8]
])

export const 스탯: Story = statusStory('dealer', {
  dungeonCrit: { physical: 105.5, magical: 67.5 },
  combat: dealerCombat,
  element: { names: ['화', '명'], value: 306 },
  efficiency: {
    role: 'dealer',
    mainStat: '힘',
    dungeonElement: 436,
    elementDamage: 201.2,
    elementGains: storyElementGains[436],
    mainStatGain: { solo: 1.56, party: 0.083 },
    attackGain: { solo: 2.93, party: 0.289 }
  }
})

const bladeCombat = storyCombat({ physical: 95.3, magical: null }, 15, [
  [130.8, 146.2, 198.6],
  [110.5, 125.9, 178.3],
  [122.6, 138, 190.4]
])

export const 스탯물리고정: Story = {
  ...statusStory(
    'dealer',
    {
      dungeonCrit: { physical: 95.3, magical: null },
      combat: bladeCombat,
      element: { names: ['암'], value: 172 },
      efficiency: {
        role: 'dealer',
        mainStat: '힘',
        dungeonElement: 302,
        elementDamage: 140.9,
        elementGains: storyElementGains[302],
        mainStatGain: { solo: 1.82, party: 0.083 },
        attackGain: { solo: 2.32, party: 0.281 }
      }
    },
    {
      jobName: '귀검사(여)',
      jobGrowName: '眞 블레이드',
      jobId: '1645c45aabb008c98406b3a16447040d',
      jobGrowId: '92da05ec93fb43406e193ffb9a2a629b'
    },
    {
      힘: 4542,
      '독립 공격': 4218,
      '암속성 강화': 172,
      '암속성 피해': 82.4,
      '화속성 강화': 150,
      '수속성 강화': 150,
      '명속성 강화': 150,
      '공격 속도': 95.8,
      '캐스팅 속도': 75.5,
      '이동 속도': 87.6,
      '쿨타임 감소': 15,
      '최종 쿨타임 감소율': 15,
      '공격력 증가': 63790.5,
      '공격력 증폭': 31,
      '특수 오브젝트 데미지': 15,
      '최종 데미지 증가': 1912304.1
    }
  ),
  play: async ({ canvas, userEvent }) => {
    const delta = await canvas.findByRole('spinbutton', { name: '속성 강화 증가량' })
    await userEvent.clear(delta)
    await userEvent.type(delta, '15')
    await userEvent.tab()
    await canvas.findByText('+2.80%')
  }
}

const battleMageCombat = storyCombat(
  { physical: 102.5, magical: 96.5 },
  70,
  [
    [183.5, 198.9, 251.3],
    [167, 182.4, 234.8],
    [179, 194.4, 246.8]
  ],
  66,
  15
)

export const 스탯컨버전: Story = statusStory(
  'dealer',
  {
    dungeonCrit: { physical: 102.5, magical: 96.5 },
    combat: battleMageCombat,
    element: { names: ['수'], value: 312 },
    efficiency: {
      role: 'dealer',
      mainStat: '힘',
      dungeonElement: 442,
      elementDamage: 203.9,
      elementGains: storyElementGains[442],
      mainStatGain: { solo: 1.61, party: 0.083 },
      attackGain: { solo: 3.11, party: 0.29 }
    }
  },
  {
    jobName: '마법사(여)',
    jobGrowName: '眞 배틀메이지',
    jobId: '3909d0b188e9c95311399f776e331da5',
    jobGrowId: '6d459bc74ba73ee4fe5cdc4655400193'
  },
  {
    힘: 5240,
    지능: 5180,
    '물리 공격': 3120,
    '마법 공격': 3080,
    '수속성 강화': 312,
    '수속성 피해': 145.4,
    '쿨타임 감소': 66,
    '쿨타임 회복속도': 15,
    '최종 쿨타임 감소율': 70,
    '공격 속도': 148.5,
    '캐스팅 속도': 132,
    '이동 속도': 144,
    '공격력 증가': 71644.5,
    '공격력 증폭': 71,
    '특수 오브젝트 데미지': 18,
    '최종 데미지 증가': 148920000
  }
)

const crusaderCombat = storyCombat({ physical: null, magical: 98.5 }, 65, [
  [105, 120.4, 172.8],
  [111.5, 126.9, 179.3],
  [108, 123.4, 175.8]
])

const crusaderSolo = storyCombat({ physical: null, magical: 103.5 }, 72, [
  [120.4],
  [119.9],
  [123.4]
])

export const 스탯남크루세이더: Story = statusStory(
  'buffer',
  {
    dungeonCrit: { physical: null, magical: 98.5 },
    combat: crusaderCombat,
    solo: crusaderSolo,
    efficiency: {
      role: 'buffer',
      mainStat: '정신력',
      buffScoreGain: 0.94,
      buffScoreDelta: 964
    }
  },
  {
    ...MALE_CRUSADER_JOB,
    jobName: '프리스트(남)',
    jobGrowName: '眞 크루세이더'
  },
  {
    체력: 6594,
    정신력: 7184,
    버프력: 310763,
    '버프력 증폭': 18,
    '독립 공격': 3004,
    '수속성 강화': 146,
    '수속성 피해': 70.7,
    '쿨타임 감소': 65,
    '최종 쿨타임 감소율': 65,
    '공격 속도': 105,
    '캐스팅 속도': 111.5,
    '이동 속도': 108,
    '공격력 증가': 71104.5,
    '공격력 증폭': 69,
    '특수 오브젝트 데미지': 23,
    '최종 데미지 증가': 11755784
  }
)

const museCombat = storyCombat({ physical: null, magical: 125.5 }, 15, [
  [111, 126.4, 178.8],
  [126.3, 141.7, 194.1],
  [108, 123.4, 175.8]
])

const museSolo = storyCombat({ physical: null, magical: 130.5 }, 32, [[126.4], [134.7], [123.4]])

export const 스탯뮤즈: Story = statusStory('buffer', {
  dungeonCrit: { physical: null, magical: 125.5 },
  combat: museCombat,
  solo: museSolo,
  efficiency: { role: 'buffer', mainStat: '정신력', buffScoreGain: 1.497, buffScoreDelta: 1534 }
})

export const 스탯분석없음: Story = tabStory('status')

export const 이력: Story = tabStory('history')

export const 이력하나: Story = tabStory(
  'history',
  storyCharacterDetail('buffer'),
  storySingleHistory
)

export const 받는중: Story = {
  ...tabStory('equipment'),
  parameters: { msw: characterDetailLoadingHandlers('dealer') }
}
