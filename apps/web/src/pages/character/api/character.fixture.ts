import type { GameTextLines, SkillWindowCatalog } from '#entities/catalog'
import type { CharacterDetailView, CharacterHistory } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'

// 캐릭터 상세 화면 테스트의 fixture에서 만든 story와 MSW handler의 값이다. 이름, 소속과 그림 주소는 실제 캐릭터가 아닌 합성 값이다.

// Storybook에서는 서버 응답과 같은 길이와 표시 정밀도로 입력 예시를 만든다.
function exampleGains(element: number) {
  const denominator = 10_500 + 45 * element

  return Array.from(
    { length: 1000 },
    (_, delta) => Math.round((450_000 * delta) / denominator) / 100
  )
}

const inquisitorGains = exampleGains(436)
const bladeGains = exampleGains(302)
const battleMageGains = exampleGains(442)

export const storyElementGains = {
  436: inquisitorGains,
  302: bladeGains,
  442: battleMageGains
}

const STORY_IDENTITY = {
  dealer: { characterId: 'story-dealer', characterName: '캐릭터1', fame: 136_647 },
  buffer: { characterId: 'story-buffer', characterName: '캐릭터2', fame: 125_689 }
} as const

const STORY_EXALTED_POTENCY: Readonly<Record<string, number>> = { 반지: 100, 보조장비: 90 }

export function storyCharacterDetail(role: 'dealer' | 'buffer'): CharacterDetailView {
  const detail = characterDetailFixture(role)
  const equipment = detail.equipment.equipment.map((item) => {
    const potency = STORY_EXALTED_POTENCY[item.slotName ?? '']

    if (potency === undefined) {
      return item
    }

    return { ...item, potency: { value: potency } }
  })
  const avatar = detail.avatar.map((item) => {
    if (item.clone?.itemId == null) {
      return item
    }

    return {
      ...item,
      clone: { ...item.clone, itemDetail: { data: { itemRarity: '커먼' } } }
    }
  })

  return {
    ...detail,
    avatar,
    equipment: { ...detail.equipment, equipment },
    character: {
      ...detail.character,
      ...STORY_IDENTITY[role],
      adventureName: '모험단1',
      guildId: 'guild-1',
      guildName: '길드1'
    },
    freshness: { lastSuccessfulFetchAt: '2026-11-09T05:08:00.000Z' }
  }
}

// 스킬 좌표와 같은 버전의 그림을 Storybook에서 함께 제공한다.
const MARKS = {
  evolution: ['/boards/ffe62b7353da.png', '/boards/8cb1d43db5cb.png'],
  enhancement: ['/boards/b6bca15d7bf1.png', '/boards/4e92cb625f55.png']
} satisfies SkillWindowCatalog['marks']

function gameText(text: string): GameTextLines {
  return [[{ text, tone: 'default' }]]
}

export const storySkillWindowCatalog: SkillWindowCatalog = {
  marks: MARKS,
  job: {
    jobId: 'at_priest',
    jobName: '프리스트(여)',
    sprite: '/boards/skills-priest.png',
    advancements: [
      {
        growtype: 2,
        name: '이단심판관',
        awakeningNames: ['헬베루스', '인페르노', '眞 이단심판관'],
        slots: [
          { skillId: 1, col: 0, row: 0, nextSkills: [] },
          { skillId: 2, col: 3, row: 1, nextSkills: [] },
          { skillId: 3, col: 1, row: 7, nextSkills: [] },
          { skillId: 4, col: 2, row: 9, nextSkills: [] },
          { skillId: 5, col: 3, row: 6, nextSkills: [] },
          { skillId: 6, col: 0, row: 5, nextSkills: [] }
        ]
      }
    ],
    skills: {
      1: {
        name: '기본기 숙련',
        kind: 'passive',
        requiredLevel: 1,
        maxLevel: 115,
        icon: { x: 140, y: 196 },
        stage: false
      },
      2: {
        name: '배우지 않은 스킬',
        kind: 'active',
        requiredLevel: 1,
        maxLevel: 10,
        icon: { x: 28, y: 0 },
        stage: false
      },
      3: {
        name: '세례의 불길',
        kind: 'active',
        requiredLevel: 35,
        maxLevel: 60,
        icon: { x: 280, y: 56 },
        stage: false,
        evolution: [
          {
            name: '정화의 세례',
            basicExplain: gameText('범위 증가'),
            explain: [[{ text: '[세례의 불길]', tone: 'default' }], ...gameText('범위 30% 증가')]
          },
          {
            name: '심판의 세례',
            basicExplain: gameText('시전 시간 감소'),
            explain: gameText('시전 시간 감소')
          }
        ]
      },
      4: {
        name: '참수',
        kind: 'active',
        requiredLevel: 45,
        maxLevel: 60,
        icon: { x: 364, y: 56 },
        stage: false,
        evolution: [
          { name: '단죄', basicExplain: gameText('공격력 증가'), explain: gameText('공격력 증가') },
          { name: '처형', basicExplain: gameText('딜레이 캔슬'), explain: gameText('딜레이 캔슬') }
        ],
        enhancement: {
          1: { explain: gameText('데미지 증가') },
          2: { explain: gameText('데미지 증가, 쿨타임 감소') }
        }
      },
      6: {
        name: '광적인 믿음',
        kind: 'active',
        requiredLevel: 25,
        maxLevel: 20,
        icon: { x: 224, y: 56 },
        stage: false
      },
      5: {
        name: '성화',
        kind: 'active',
        requiredLevel: 25,
        maxLevel: 60,
        icon: { x: 196, y: 56 },
        stage: false,
        enhancement: {
          1: { explain: gameText('데미지 증가') },
          2: { explain: gameText('데미지 증가, 쿨타임 감소') }
        }
      }
    }
  }
}

export const storyBuffSkillWindowCatalog: SkillWindowCatalog = {
  marks: MARKS,
  job: {
    jobId: 'archer',
    jobName: '아처',
    sprite: '/boards/web2811/skills-archer.png',
    advancements: [
      {
        growtype: 1,
        name: '뮤즈',
        awakeningNames: ['眞 뮤즈'],
        slots: [{ skillId: 48, col: 0, row: 3, nextSkills: [] }]
      }
    ],
    skills: {
      48: {
        name: '러블리 템포',
        kind: 'active',
        requiredLevel: 30,
        maxLevel: 40,
        icon: { x: 364, y: 56 },
        stage: false
      }
    }
  }
}

const HISTORY_LATEST = '2026-12-29T01:13:00.000Z'
const HISTORY_WEAPON = '2026-12-28T22:10:00.000Z'
const HISTORY_ENCHANT = '2026-12-27T13:14:00.000Z'
const HISTORY_SHOES = '2026-12-18T06:40:00.000Z'
const HISTORY_METRICS = [
  ['2026-11-08T12:51:00.000Z', 131980, 1168000, 2180, 92],
  ['2026-11-12T00:10:00.000Z', 132420, 1176500, 2220, 93],
  ['2026-11-17T11:15:00.000Z', 132877, 1182900, 2260, 94],
  ['2026-11-21T05:30:00.000Z', 132880, 1184100, 2300, 94],
  ['2026-11-28T14:45:00.000Z', 132890, 1186400, 2300, 94],
  ['2026-12-04T09:10:00.000Z', 132950, 1189200, 2320, 95],
  ['2026-12-11T12:57:00.000Z', 133087, 1195400, 2320, 95],
  [HISTORY_SHOES, 133507, 1213810, 2390, 96],
  ['2026-12-24T10:09:00.000Z', 135187, 1266000, 2480, 98],
  [HISTORY_ENCHANT, 135527, 1296877, 2480, 98],
  [HISTORY_WEAPON, 136647, 1361227, 2555, 100],
  [HISTORY_LATEST, 136647, 1369647, 2555, 100]
] as const

const weapon = {
  itemId: '4c2c36b92f60155c579d36eea9786324',
  itemName: '시크릿 듀엣',
  itemRarity: '에픽'
}

function historyItems(
  observedAt: string,
  index: number
): CharacterHistory['changes'][number]['items'] {
  if (index === 0) {
    return []
  }

  switch (observedAt) {
    case HISTORY_LATEST:
      return [
        {
          kind: 'artifact',
          slotColor: 'RED',
          itemId: '5d87be5ea086559ac4cebbf3419be5ec',
          itemName: '[이벤트]타오르는 황혼의 공명',
          itemRarity: '유니크',
          replaced: {
            itemId: '1c72c987497d0ba4f294a1561f5d47df',
            itemName: '비룡의 기운찬 발톱',
            itemRarity: '레어'
          }
        }
      ]
    case HISTORY_WEAPON:
      return [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          itemId: '89c42c1d02e6749244ce518e9b34e1c7',
          itemName: '재앙의 송곳니',
          itemRarity: '태초',
          replaced: weapon,
          fields: []
        },
        {
          kind: 'set',
          setItemId: 'set-golden',
          setItemName: '황금향의 축복',
          fields: [{ field: 'point', name: null, before: 2480, after: 2555 }]
        }
      ]
    case HISTORY_ENCHANT:
      return [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          ...weapon,
          replaced: null,
          fields: [{ field: 'refine', name: null, before: 7, after: 8 }]
        },
        {
          kind: 'equipment',
          slotId: 'JACKET',
          slotName: '상의',
          itemId: '11f55a9437e514d46ee55c8a8ae82b7e',
          itemName: '긍휼 속 자비의 상의',
          itemRarity: '에픽',
          replaced: null,
          fields: [
            { field: 'enchant', name: '최종 데미지 증가', before: '1%', after: '3%' },
            { field: 'amplify', name: null, before: 10, after: 11 }
          ]
        }
      ]
    case HISTORY_SHOES:
      return [
        {
          kind: 'equipment',
          slotId: 'SHOES',
          slotName: '신발',
          itemId: 'e6360b073291b20bd81c830fe5b52962',
          itemName: '고요한 안식의 신발',
          itemRarity: '에픽',
          replaced: null,
          fields: [{ field: 'reinforce', name: null, before: 11, after: 12 }]
        },
        {
          kind: 'equipment',
          slotId: 'AMULET',
          slotName: '목걸이',
          itemId: 'f774b185f71d9f5e7a712aa842e8ebba',
          itemName: '성스러운 믿음의 목걸이',
          itemRarity: '태초',
          replaced: null,
          fields: [{ field: 'tune', name: null, before: 1, after: 2 }]
        }
      ]
    default: {
      const before = index + 4
      const after = index + 5

      return [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          ...weapon,
          replaced: null,
          fields: [{ field: 'reinforce', name: null, before, after }]
        }
      ]
    }
  }
}

const basics = HISTORY_METRICS.map(([observedAt, fame]) => ({ observedAt, fame }))
const scores: CharacterHistory['scores'] = HISTORY_METRICS.map(([observedAt, , value]) => ({
  observedAt,
  calculator: 'equipment',
  value,
  approximate: null
}))

const equipment = HISTORY_METRICS.slice(0, -1).map(([at]) => at)
const latestAvatarChanges: CharacterHistory['changes'][number]['avatarChanges'] = [
  {
    kind: 'option',
    slotId: 'HEADGEAR',
    slotName: '모자 아바타',
    before: '지능 55 증가',
    after: '정신력 55 증가'
  }
]

const shoesOathChanges: CharacterHistory['changes'][number]['oathChanges'] = [
  {
    kind: 'tune',
    slotNo: 0,
    item: {
      itemId: '089e68a1c3a6103f1323dc51c231d6ab',
      itemName: '용투 : 완전한 광휘 결정',
      itemRarity: '에픽'
    },
    before: 2,
    after: 3
  },
  {
    kind: 'upgrade',
    stepName: '<묵언의 진의> - 첫 번째 진의',
    before: '내면의 조율',
    after: '고요한 호흡'
  }
]

const changes = HISTORY_METRICS.map(([observedAt, , , setPoint, mistLevel], index) => {
  const first = index === 0
  const items = historyItems(observedAt, index)
  const skillCode = observedAt >= HISTORY_ENCHANT ? 'example-skill-code' : null
  const avatarChanges = observedAt === HISTORY_LATEST ? latestAvatarChanges : []
  const oathChanges = observedAt === HISTORY_SHOES ? shoesOathChanges : []

  return {
    observedAt,
    first,
    setPoint,
    mistLevel,
    items,
    skillCode,
    avatarChanges,
    oathChanges
  }
})

export const storyHistory: CharacterHistory = {
  basics,
  scores,
  sectionChanges: {
    equipment,
    creature: [HISTORY_LATEST],
    avatar: [HISTORY_LATEST],
    skill_style: [HISTORY_ENCHANT],
    oath: [HISTORY_SHOES],
    buff_equipment: [HISTORY_SHOES],
    mist_assimilation: [HISTORY_WEAPON]
  },
  nameChanges: [
    { kind: 'character', at: '2025-01-23T13:52:00.000Z', before: '캐릭터3', after: '캐릭터1' },
    { kind: 'adventure', at: '2026-01-28T19:29:00.000Z', before: '모험단2', after: '모험단1' }
  ],
  changes
}

export const storySingleHistory: CharacterHistory = {
  basics: [{ observedAt: HISTORY_LATEST, fame: 125689 }],
  scores: [{ observedAt: HISTORY_LATEST, calculator: 'buff', value: 4000000, approximate: null }],
  sectionChanges: { equipment: [HISTORY_LATEST] },
  nameChanges: [],
  changes: [
    {
      observedAt: HISTORY_LATEST,
      first: true,
      setPoint: 2555,
      mistLevel: 100,
      items: [],
      skillCode: null,
      avatarChanges: [],
      oathChanges: []
    }
  ]
}
