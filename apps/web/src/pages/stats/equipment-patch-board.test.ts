// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { type ItemStats, type SetStats, TITLE_SLOT, WEAPON_SLOT } from '#entities/ranking'
import { emptyItemStats, emptySetStats } from './api/equipment-patch.fixture'
import { type EquipmentSnapshot, equipmentPatchBoardOf } from './equipment-patch-board'

const COMPUTED_AT = '2026-12-01T15:00:00.000Z'
const DRAGON = 'b92ca7784123b5fea9cea40144925194'
const GOLD = '7f788a703a87d783079b41d0fe6448c9'

type Counts = readonly (readonly [string, number])[]
type WeaponCounts = readonly (
  | readonly [string, number]
  | readonly [string, number, Partial<ReturnType<typeof item>>]
)[]

function item(itemId: string, name: string, count: number) {
  return {
    itemId,
    name,
    typeDetail: null as string | null,
    rarity: null as string | null,
    level: null as number | null,
    count
  }
}

// 따로 적지 않은 무기는 이번 시즌 태초 무기다.
function weapon([name, count, overrides = {}]: WeaponCounts[number]) {
  return { ...item(name, name, count), typeDetail: '도', rarity: '태초', level: 115, ...overrides }
}

function snapshot(
  sampleSize: number,
  {
    equipmentSets = [],
    weapons = [],
    titles = [],
    oathUpgrades = []
  }: {
    equipmentSets?: Counts
    weapons?: WeaponCounts
    titles?: Counts
    oathUpgrades?: ItemStats['oathUpgrades']
  }
): EquipmentSnapshot {
  const counted = equipmentSets.reduce((sum, [, count]) => sum + count, 0)
  const sets: SetStats = {
    ...emptySetStats,
    computedAt: COMPUTED_AT,
    sampleSize,
    equipmentSets: [
      ...equipmentSets.map(([setId, count]) => ({ setId, name: null, count })),
      { setId: null, name: null, count: sampleSize - counted }
    ],
    oathSets: [
      { setId: null, name: null, count: sampleSize, options: [{ name: null, count: sampleSize }] }
    ]
  }

  const items: ItemStats = {
    ...emptyItemStats,
    computedAt: COMPUTED_AT,
    sampleSize,
    slots: [
      { slotId: WEAPON_SLOT, items: weapons.map(weapon) },
      { slotId: TITLE_SLOT, items: titles.map(([name, count]) => item(name, name, count)) }
    ],
    oathUpgrades
  }

  return { items, sets }
}

function ratesOf(before: EquipmentSnapshot, after: EquipmentSnapshot) {
  const board = equipmentPatchBoardOf(before, after)

  if (board.status !== 'rates') {
    throw new Error(`비교 표가 아니라 ${board.status}다`)
  }

  return board
}

describe('장비 세트, 서약, 무기 표', () => {
  it('두 날짜의 채택률을 표본 수로 나눠 소수 첫째 자리로 보이고, 증감의 절댓값이 큰 순서로 놓는다', () => {
    const before = snapshot(1000, {
      equipmentSets: [
        [DRAGON, 238],
        [GOLD, 223]
      ]
    })
    const after = snapshot(800, {
      equipmentSets: [
        [DRAGON, 229],
        [GOLD, 156]
      ]
    })

    const { equipmentSets } = ratesOf(before, after)

    expect(
      equipmentSets.rows.map(({ name, before, after, change }) => [name, before, after, change])
    ).toEqual([
      ['용투장', 23.8, 28.6, { points: 4.8, trend: 'up' }],
      ['황금향', 22.3, 19.5, { points: -2.8, trend: 'down' }],
      ['세트 없음', 53.9, 51.9, { points: -2, trend: 'down' }]
    ])
    expect(equipmentSets.max).toBe(53.9)
  })

  it('증감이 같으면 패치 후 채택률이 높은 순서이고, 한쪽 날짜에만 있는 항목은 없는 쪽을 0.0%로 본다', () => {
    const before = snapshot(1000, {
      weapons: [
        ['요도', 100],
        ['차원도', 300]
      ]
    })
    const after = snapshot(1000, {
      weapons: [
        ['요도', 150],
        ['차원도', 350],
        ['발뭉', 50]
      ]
    })

    const { weapons } = ratesOf(before, after)

    expect(weapons.rows.map(({ name, before, after }) => [name, before, after])).toEqual([
      ['차원도', 30, 35],
      ['요도', 10, 15],
      ['발뭉', 0, 5]
    ])
  })

  it('두 날짜 모두 0.0%로 반올림되는 무기는 두지 않는다', () => {
    const before = snapshot(4000, {
      weapons: [
        ['발뭉', 3000],
        ['첫 섬광', 1]
      ]
    })
    const after = snapshot(4000, { weapons: [['발뭉', 3000]] })

    const { weapons } = ratesOf(before, after)

    expect(weapons.rows.map(({ name }) => name)).toEqual(['발뭉'])
  })

  it('무기는 이번 시즌 태초 무기만 두고, 접두사만 다른 무기를 접두사 없는 무기의 행으로 합친다', () => {
    const before = snapshot(1000, {
      weapons: [
        ['요도', 200],
        ['억압 - 요도', 100],
        ['검은 질병의 요도', 50],
        ['피의 한', 300, { rarity: '에픽', level: 75 }],
        ['첫 섬광', 200, { level: 110 }]
      ]
    })
    const after = snapshot(1000, {
      weapons: [
        ['억압 - 요도', 300],
        ['요도', 100]
      ]
    })

    const { weapons } = ratesOf(before, after)

    expect(weapons.rows.map(({ key, name, before, after }) => [key, name, before, after])).toEqual(
      [['요도', '요도', 35, 40]]
    )
  })
})

it('플래티넘 레벨은 그 부위가 저장된 캐릭터 수로 나누고, 레벨 오름차순으로 두 날짜 모두 0.0%인 레벨은 뺀다', () => {
  const before = snapshot(4000, {
    titles: [
      ['칭호[75Lv]', 600],
      ['칭호[30Lv]', 300],
      ['칭호[100Lv]', 1],
      ['칭호', 2099]
    ]
  })
  const after = snapshot(4000, {
    titles: [
      ['칭호[75Lv]', 300],
      ['칭호[30Lv]', 300],
      ['칭호', 400]
    ]
  })

  const { levels } = ratesOf(before, after)

  expect(levels).toEqual([
    {
      slotId: TITLE_SLOT,
      name: '칭호',
      levels: [
        { level: 30, rate: { before: 10, after: 30, trend: 'up' } },
        { level: 75, rate: { before: 20, after: 30, trend: 'up' } }
      ]
    }
  ])
})

it('묵언의 진의는 단계마다 그 단계의 선택 수 합으로 나누고, 1~4단계와 5~9단계의 범례를 나눈다', () => {
  const before = snapshot(1000, {
    oathUpgrades: [
      {
        step: 1,
        options: [
          { name: '강인한 통찰', count: 300 },
          { name: '고요한 호흡', count: 100 }
        ]
      },
      { step: 5, options: [{ name: '이어진 걸음', count: 200 }] }
    ]
  })
  const after = snapshot(1000, {
    oathUpgrades: [
      {
        step: 1,
        options: [
          { name: '강인한 통찰', count: 100 },
          { name: '고요한 호흡', count: 100 },
          { name: '깨어난 서약', count: 200 }
        ]
      },
      { step: 5, options: [{ name: '이어진 걸음', count: 200 }] }
    ]
  })

  const { oathUpgrades } = ratesOf(before, after)

  expect(
    oathUpgrades.map(({ legend, steps }) => ({
      legend: legend.map(({ name }) => name),
      steps: steps.map(({ name, choices }) => [name, choices.map(({ rate }) => rate)])
    }))
  ).toEqual([
    {
      legend: ['최종 데미지', '쿨타임 감소', '서약 포인트'],
      steps: [
        [
          '첫 번째 진의',
          [
            { before: 75, after: 25, trend: 'down' },
            { before: 25, after: 25, trend: 'flat' },
            { before: 0, after: 50, trend: 'up' }
          ]
        ]
      ]
    },
    {
      legend: ['이동속도', '범위', '방어력'],
      steps: [
        [
          '다섯 번째 진의',
          [
            { before: 100, after: 100, trend: 'flat' },
            { before: 0, after: 0, trend: 'flat' },
            { before: 0, after: 0, trend: 'flat' }
          ]
        ]
      ]
    }
  ])
})

describe('상태', () => {
  it('패치 후 날짜의 저장분이 없으면 패치 후 값 없음이다', () => {
    const empty = { items: emptyItemStats, sets: emptySetStats }
    const { items, sets } = snapshot(1000, {})

    expect(equipmentPatchBoardOf(snapshot(1000, {}), empty).status).toBe('no-after')
    expect(equipmentPatchBoardOf(snapshot(1000, {}), { items, sets: emptySetStats }).status).toBe(
      'no-after'
    )
    expect(equipmentPatchBoardOf(snapshot(1000, {}), { items: emptyItemStats, sets }).status).toBe(
      'no-after'
    )
  })

  it('어느 한쪽 날짜의 표본이 20명 미만이면 표본 부족이다', () => {
    expect(equipmentPatchBoardOf(snapshot(19, {}), snapshot(1000, {})).status).toBe('few-samples')
    expect(equipmentPatchBoardOf(snapshot(1000, {}), snapshot(19, {})).status).toBe('few-samples')
    expect(equipmentPatchBoardOf(snapshot(20, {}), snapshot(20, {})).status).toBe('rates')
  })
})
