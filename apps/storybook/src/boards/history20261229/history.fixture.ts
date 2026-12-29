import type { HistoryFieldChange, HistoryNameChange } from '#entities/character'

export type BoardItemRef = Readonly<{
  itemId: string | null
  itemName: string
  itemRarity: string | null
}>

export type BoardChangeItem =
  | Readonly<{
      kind: 'equipment'
      slotId: string
      slotName: string
      after: BoardItemRef | null
      before: BoardItemRef | null
      fields: readonly HistoryFieldChange[]
    }>
  | Readonly<{
      kind: 'artifact'
      slotColor: 'RED' | 'BLUE' | 'GREEN'
      after: BoardItemRef | null
      before: BoardItemRef | null
    }>
  | Readonly<{
      kind: 'set'
      setItemId: string
      setItemName: string
      fields: readonly HistoryFieldChange[]
    }>

export type BoardHistoryRecord = Readonly<{
  observedAt: string
  first: boolean
  fame: number
  score: number
  setPoint: number
  mistLevel: number
  items: readonly BoardChangeItem[]
  otherChangedSections: readonly string[]
}>

export type BoardHistoryData = Readonly<{
  scoreLabel: '장비 점수' | '버프 점수'
  role: 'dealer' | 'buffer'
  records: readonly BoardHistoryRecord[]
  nameChanges: readonly HistoryNameChange[]
}>

export const ARTIFACT_COLOR_LABELS: Readonly<Record<'RED' | 'BLUE' | 'GREEN', string>> = {
  RED: '레드',
  BLUE: '블루',
  GREEN: '그린'
}

export const BOARD_NOW = Date.parse('2026-12-29T10:25:00+09:00')

export const BOARD_HISTORY_DATA: BoardHistoryData = {
  scoreLabel: '장비 점수',
  role: 'dealer',
  records: [
    {
      observedAt: '2026-12-29T10:13:00+09:00',
      first: false,
      fame: 136_647,
      score: 1_369_647,
      setPoint: 2555,
      mistLevel: 100,
      otherChangedSections: ['아바타'],
      items: [
        {
          kind: 'artifact',
          slotColor: 'RED',
          before: {
            itemId: '1c72c987497d0ba4f294a1561f5d47df',
            itemName: '비룡의 기운찬 발톱',
            itemRarity: '레어'
          },
          after: {
            itemId: '5d87be5ea086559ac4cebbf3419be5ec',
            itemName: '[이벤트]타오르는 황혼의 공명',
            itemRarity: '유니크'
          }
        },
        {
          kind: 'artifact',
          slotColor: 'GREEN',
          before: {
            itemId: '38f71f365f1db37308f7f107d372c866',
            itemName: '차오르는 수호자의 망토',
            itemRarity: '레어'
          },
          after: {
            itemId: 'aecfe66a42894ce37646ebf629f616f9',
            itemName: '빛을 머금은 이슬',
            itemRarity: '유니크'
          }
        }
      ]
    },
    {
      observedAt: '2026-12-29T07:10:00+09:00',
      first: false,
      fame: 136_647,
      score: 1_361_227,
      setPoint: 2555,
      mistLevel: 100,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          before: {
            itemId: '4c2c36b92f60155c579d36eea9786324',
            itemName: '시크릿 듀엣',
            itemRarity: '에픽'
          },
          after: {
            itemId: '89c42c1d02e6749244ce518e9b34e1c7',
            itemName: '재앙의 송곳니',
            itemRarity: '태초'
          },
          fields: []
        },
        {
          kind: 'set',
          setItemId: 'set-golden',
          setItemName: '황금향의 축복',
          fields: [{ field: 'point', name: null, before: 2480, after: 2555 }]
        }
      ]
    },
    {
      observedAt: '2026-12-27T22:14:00+09:00',
      first: false,
      fame: 135_527,
      score: 1_296_877,
      setPoint: 2480,
      mistLevel: 98,
      otherChangedSections: ['스킬'],
      items: [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          before: null,
          after: {
            itemId: '4c2c36b92f60155c579d36eea9786324',
            itemName: '시크릿 듀엣',
            itemRarity: '에픽'
          },
          fields: [{ field: 'refine', name: null, before: 7, after: 8 }]
        },
        {
          kind: 'equipment',
          slotId: 'JACKET',
          slotName: '상의',
          before: null,
          after: {
            itemId: '11f55a9437e514d46ee55c8a8ae82b7e',
            itemName: '긍휼 속 자비의 상의',
            itemRarity: '에픽'
          },
          fields: [
            { field: 'enchant', name: '최종 데미지 증가', before: '1%', after: '3%' },
            { field: 'amplify', name: null, before: 10, after: 11 }
          ]
        }
      ]
    },
    {
      observedAt: '2026-12-24T19:09:00+09:00',
      first: false,
      fame: 135_187,
      score: 1_266_000,
      setPoint: 2480,
      mistLevel: 98,
      otherChangedSections: ['서약'],
      items: [
        {
          kind: 'equipment',
          slotId: 'RING',
          slotName: '반지',
          before: {
            itemId: '40249d82eafb0137b0e081a94c40785d',
            itemName: '견습 여우의 매혹 반지',
            itemRarity: '유니크'
          },
          after: {
            itemId: 'f8f5673ee549e8de296b3c2ba1593ca4',
            itemName: '거룩한 희생의 반지',
            itemRarity: '태초'
          },
          fields: []
        },
        {
          kind: 'equipment',
          slotId: 'WRIST',
          slotName: '팔찌',
          before: {
            itemId: '463cc16ca330c26a15caba314d2c1a5c',
            itemName: '고유 - 모독자의 조소 팔찌',
            itemRarity: '에픽'
          },
          after: {
            itemId: '1d102027205b181ec94bd03581f30fe6',
            itemName: '드러난 진실의 팔찌',
            itemRarity: '태초'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-12-18T15:40:00+09:00',
      first: false,
      fame: 133_507,
      score: 1_213_810,
      setPoint: 2390,
      mistLevel: 96,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'SHOES',
          slotName: '신발',
          before: null,
          after: {
            itemId: 'e6360b073291b20bd81c830fe5b52962',
            itemName: '고요한 안식의 신발',
            itemRarity: '에픽'
          },
          fields: [{ field: 'reinforce', name: null, before: 11, after: 12 }]
        },
        {
          kind: 'equipment',
          slotId: 'AMULET',
          slotName: '목걸이',
          before: null,
          after: {
            itemId: 'f774b185f71d9f5e7a712aa842e8ebba',
            itemName: '성스러운 믿음의 목걸이',
            itemRarity: '태초'
          },
          fields: [{ field: 'tune', name: null, before: 1, after: 2 }]
        }
      ]
    },
    {
      observedAt: '2026-12-11T21:57:00+09:00',
      first: false,
      fame: 133_087,
      score: 1_195_400,
      setPoint: 2320,
      mistLevel: 95,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'TITLE',
          slotName: '칭호',
          before: {
            itemId: '74711128d2d0739c4f5d38b488d2be2c',
            itemName: '[EVENT]세리아의 풍성한 선물 Ver.2',
            itemRarity: '레어'
          },
          after: {
            itemId: '6f008c0c92c0346b114d2ffdafb92292',
            itemName: '프로스트의 전설 플래티넘[35Lv]',
            itemRarity: '레어'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-12-04T18:10:00+09:00',
      first: false,
      fame: 132_950,
      score: 1_189_200,
      setPoint: 2320,
      mistLevel: 95,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'EARRING',
          slotName: '귀걸이',
          before: {
            itemId: '3c72626a0afb037b8b2b1f226eca6176',
            itemName: '고위 여우의 속삭임 귀걸이',
            itemRarity: '에픽'
          },
          after: {
            itemId: '523be2dc115d046a3ce5ab76f5e1e42b',
            itemName: '강인한 절제의 귀걸이',
            itemRarity: '에픽'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-11-28T23:45:00+09:00',
      first: false,
      fame: 132_890,
      score: 1_186_400,
      setPoint: 2300,
      mistLevel: 94,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'MAGIC_STON',
          slotName: '마법석',
          before: {
            itemId: '9623d7f5197b40a96dffd78c65d57287',
            itemName: '고위 여우의 구슬 마법석',
            itemRarity: '에픽'
          },
          after: {
            itemId: 'b797e5b10819d9edb772d6cc69f7561d',
            itemName: '무결한 순수의 마법석',
            itemRarity: '에픽'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-11-21T14:30:00+09:00',
      first: false,
      fame: 132_880,
      score: 1_184_100,
      setPoint: 2300,
      mistLevel: 94,
      otherChangedSections: ['버프 강화'],
      items: [
        {
          kind: 'equipment',
          slotId: 'SUPPORT',
          slotName: '보조장비',
          before: {
            itemId: 'dd267f29006748266a62a816b5b05d48',
            itemName: '수습 여우의 숨결 부적 보조장비',
            itemRarity: '레전더리'
          },
          after: {
            itemId: '819d0bd846c913248d30c8b1e4e53755',
            itemName: '초연한 청렴의 보조장비',
            itemRarity: '에픽'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-11-17T20:15:00+09:00',
      first: false,
      fame: 132_877,
      score: 1_182_900,
      setPoint: 2260,
      mistLevel: 94,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'WAIST',
          slotName: '벨트',
          before: {
            itemId: '893d167b57f729204fb8278bf05d676f',
            itemName: '견습 여우의 비밀 벨트',
            itemRarity: '유니크'
          },
          after: {
            itemId: '20c367fa5eaccbaa7b9fe372d4b94170',
            itemName: '완전한 침묵의 벨트',
            itemRarity: '에픽'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-11-12T09:10:00+09:00',
      first: false,
      fame: 132_420,
      score: 1_176_500,
      setPoint: 2220,
      mistLevel: 93,
      otherChangedSections: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'PANTS',
          slotName: '하의',
          before: {
            itemId: 'cceec27707a6dbd029322483c679c124',
            itemName: '견습 여우의 그림자 하의',
            itemRarity: '유니크'
          },
          after: {
            itemId: '607ee0da46bf24a4b211bff52f3c05f1',
            itemName: '명예로운 공경의 하의',
            itemRarity: '에픽'
          },
          fields: []
        }
      ]
    },
    {
      observedAt: '2026-11-08T21:51:00+09:00',
      first: true,
      fame: 131_980,
      score: 1_168_000,
      setPoint: 2180,
      mistLevel: 92,
      otherChangedSections: [],
      items: []
    }
  ],
  nameChanges: [
    { kind: 'character', at: '2025-02-13T11:00:00.000Z', before: '캐릭터3', after: '캐릭터1' },
    { kind: 'adventure', at: '2026-01-28T10:29:00.000Z', before: '모험단2', after: '모험단1' }
  ]
}
