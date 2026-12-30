import { describe, expect, it } from 'vitest'
import { type CharacterHistory, characterHistorySchema, toHistoryPoints } from './character-history'

const FIRST = '2026-11-05T13:00:00.000Z'
const SECOND = '2026-11-08T06:31:00.000Z'
const THIRD = '2026-11-13T11:40:00.000Z'

const noDetails = { skillCode: null, avatarChanges: [], oathChanges: [] }

function history(overrides: Partial<CharacterHistory> = {}): CharacterHistory {
  return {
    basics: [
      { observedAt: FIRST, fame: 134861 },
      { observedAt: THIRD, fame: 135980 }
    ],
    scores: [
      { observedAt: FIRST, calculator: 'equipment', value: 1268402, approximate: null },
      { observedAt: FIRST, calculator: 'buff', value: 4000000, approximate: null },
      { observedAt: SECOND, calculator: 'equipment', value: 1281950, approximate: null }
    ],
    sectionChanges: {
      equipment: [FIRST, SECOND],
      avatar: [FIRST],
      creature: [FIRST, THIRD],
      buff_avatar: [FIRST, SECOND],
      buff_equipment: [SECOND],
      skill_style: [THIRD],
      mist_assimilation: [THIRD],
      status: [FIRST, SECOND, THIRD]
    },
    nameChanges: [],
    changes: [
      { ...noDetails, observedAt: FIRST, first: true, setPoint: null, mistLevel: null, items: [] },
      {
        observedAt: SECOND,
        ...noDetails,
        first: false,
        setPoint: 2455,
        mistLevel: 98,
        items: [
          {
            kind: 'equipment',
            slotId: 'HEAD',
            slotName: '머리어깨',
            itemId: 'new',
            itemName: '머리어깨 2',
            itemRarity: '에픽',
            replaced: { itemId: 'old', itemName: '머리어깨 1', itemRarity: '레전더리' },
            fields: []
          },
          {
            kind: 'set',
            setItemId: 'set-1',
            setItemName: '세트 1',
            fields: [{ field: 'point', name: null, before: 2400, after: 2455 }]
          }
        ]
      },
      {
        observedAt: THIRD,
        ...noDetails,
        first: false,
        setPoint: 2455,
        mistLevel: 98,
        items: [
          {
            kind: 'artifact',
            slotColor: 'RED',
            itemId: 'new',
            itemName: '아티팩트 2',
            itemRarity: '유니크',
            replaced: null
          },
          {
            kind: 'artifact',
            slotColor: 'BLUE',
            itemId: 'new',
            itemName: '아티팩트 3',
            itemRarity: '유니크',
            replaced: null
          }
        ]
      }
    ],
    ...overrides
  }
}

describe('toHistoryPoints', () => {
  it('변경점 시점을 최신 순으로 두고 그 시각까지 받은 명성과 고른 계산기의 점수를 붙인다', () => {
    const points = toHistoryPoints(history(), 'equipment')

    expect(points.map(({ observedAt, fame, score }) => ({ observedAt, fame, score }))).toEqual([
      { observedAt: THIRD, fame: 135980, score: 1281950 },
      { observedAt: SECOND, fame: 134861, score: 1281950 },
      { observedAt: FIRST, fame: 134861, score: 1268402 }
    ])
    expect(toHistoryPoints(history(), 'buff').map(({ score }) => score)).toEqual([
      4000000, 4000000, 4000000
    ])
  })

  it('시점의 점수가 근사값으로 저장한 이력이면 그 시점을 근사값으로 표시한다', () => {
    const scores: CharacterHistory['scores'] = [
      { observedAt: FIRST, calculator: 'equipment', value: 1268402, approximate: null },
      {
        observedAt: SECOND,
        calculator: 'equipment',
        value: 1250000,
        approximate: { source: 'legacy_fusion_policy_a' }
      }
    ]
    const points = toHistoryPoints(history({ scores }), 'equipment')

    expect(points.map(({ score, approximate }) => [score, approximate])).toEqual([
      [1250000, true],
      [1250000, true],
      [1268402, false]
    ])
  })

  it('근사 여부를 보내지 않는 API의 점수 이력은 정확한 점수로 읽는다', () => {
    const { scores } = characterHistorySchema.parse({
      ...history(),
      scores: [{ observedAt: FIRST, calculator: 'equipment', value: 1268402 }]
    })

    expect(scores).toEqual([
      { observedAt: FIRST, calculator: 'equipment', value: 1268402, approximate: null }
    ])
  })

  it('같은 시각의 비장비 변경만 표시하고 버프 강화는 한 번만 표시한다', () => {
    const [third, second, first] = toHistoryPoints(history(), 'equipment')

    expect(third?.changedSections).toEqual(['아티팩트', '스킬', '안개 융화'])
    expect(second?.changedSections).toEqual(['버프 강화'])
    expect(first?.changedSections).toEqual([])
  })

  it('명성이나 점수 이력이 그 시각보다 늦게만 있으면 값을 비운다', () => {
    const points = toHistoryPoints(
      history({ basics: [{ observedAt: THIRD, fame: 135980 }], scores: [] }),
      'equipment'
    )

    expect(points.map(({ fame, score }) => [fame, score])).toEqual([
      [135980, null],
      [null, null],
      [null, null]
    ])
  })
})

it('구 API의 시점은 스킬 코드를 비우고 아바타와 서약 배지를 섹션 시각으로 유지한다', () => {
  const old = { observedAt: THIRD, first: false, setPoint: 0, mistLevel: 0, items: [] }
  const parsed = characterHistorySchema.parse({
    ...history(),
    sectionChanges: { avatar: [THIRD], oath: [THIRD], skill_style: [THIRD] },
    changes: [old]
  })
  const [point] = toHistoryPoints(parsed, 'equipment')
  expect(point?.skillCode).toBeNull()
  expect(point?.avatarChanges).toEqual([])
  expect(point?.oathChanges).toEqual([])
  expect(point?.changedSections).toEqual(['아바타', '스킬', '서약'])
})

it('새 API에서 아바타나 서약 상세 변경이 비어 있으면 섹션 시각이 있어도 배지를 표시하지 않는다', () => {
  const current = {
    observedAt: THIRD,
    first: false,
    setPoint: 0,
    mistLevel: 0,
    items: [
      {
        kind: 'artifact' as const,
        slotColor: 'RED',
        itemId: 'artifact-3',
        itemName: '아티팩트 3',
        itemRarity: '유니크',
        replaced: null
      }
    ],
    skillCode: null,
    avatarChanges: [],
    oathChanges: []
  }
  const [point] = toHistoryPoints(
    {
      ...history(),
      sectionChanges: { avatar: [THIRD], oath: [THIRD], skill_style: [THIRD] },
      changes: [current]
    },
    'equipment'
  )

  expect(point?.changedSections).toEqual(['아티팩트', '스킬'])
})
