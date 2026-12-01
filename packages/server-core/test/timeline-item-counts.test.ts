import assert from 'node:assert/strict'
import test from 'node:test'
import type { ItemDictionaryEntry, TimelineItemInput } from '@dfragon/database'
import { toStoredTimeline } from '../src/domain/character-timeline/index.js'

// 합성 획득 기록과 아이템 사전이다. 실제 캐릭터, Neople 응답과 관계없다.
const at = (time: string) => new Date(`${time}+09:00`)

function acquired(
  time: string,
  itemRarity: string | null,
  code = 505,
  itemId: string | null = 'armor'
): TimelineItemInput {
  return {
    code,
    occurredAt: at(time),
    name: '아이템 획득',
    itemId,
    itemName: '합성 아이템',
    itemRarity,
    data: {}
  }
}

function entry(
  itemId: string,
  itemType: string | null,
  availableLevel: number | null,
  itemRarity: string | null = null
): ItemDictionaryEntry {
  return {
    itemId,
    availableLevel,
    itemType,
    itemTypeDetail: null,
    itemRarity,
    setItemId: null,
    setItemName: null
  }
}

const dictionary = new Map(
  [
    entry('armor', '방어구', 115),
    entry('title', '액세서리', 1),
    entry('fusion', '융합석', 115),
    entry('crafted-primeval', '서약결정', 115, '태초'),
    entry('crafted-legendary', '서약결정', 115, '레전더리')
  ].map((value) => [value.itemId, value])
)

const store = (items: readonly TimelineItemInput[]) =>
  toStoredTimeline({ events: [], items: [...items] }, dictionary)

test('태초, 신화, 에픽과 등급 없는 획득, 강화 기록은 행으로 두고 레전더리와 그 아래 등급은 갯수로 센다', () => {
  const named = [
    acquired('2026-07-18T12:00:00', '태초'),
    acquired('2026-07-18T12:01:00', '신화'),
    acquired('2026-07-18T12:02:00', '에픽'),
    acquired('2026-07-18T12:03:00', null),
    acquired('2026-07-18T12:04:00', '레전더리', 402)
  ]
  const { items, counts } = store([
    ...named,
    acquired('2026-07-18T12:05:00', '레전더리'),
    acquired('2026-07-18T12:06:00', '레어', 505, 'unknown')
  ])

  assert.deepEqual(items, named)
  assert.deepEqual(counts, [
    {
      code: 505,
      occurredAt: at('2026-07-18T12:05:00'),
      itemRarity: '레전더리',
      equipmentLevel: 115,
      count: 1
    },
    {
      code: 505,
      occurredAt: at('2026-07-18T12:06:00'),
      itemRarity: '레어',
      equipmentLevel: 0,
      count: 1
    }
  ])
})

test('에픽은 THE NEXT JOURNEY 시작부터 중천 시작 전까지만 갯수로 센다', () => {
  const { items, counts } = store([
    acquired('2022-03-17T05:59:00', '에픽'),
    acquired('2022-03-17T06:00:00', '에픽'),
    acquired('2025-01-09T05:59:00', '에픽'),
    acquired('2025-01-09T06:00:00', '에픽')
  ])

  assert.deepEqual(
    items.map(({ occurredAt }) => occurredAt),
    [at('2022-03-17T05:59:00'), at('2025-01-09T06:00:00')]
  )
  assert.deepEqual(
    counts.map(({ occurredAt, itemRarity }) => ({ occurredAt, itemRarity })),
    [
      { occurredAt: at('2022-03-17T06:00:00'), itemRarity: '에픽' },
      { occurredAt: at('2025-01-09T05:59:00'), itemRarity: '에픽' }
    ]
  )
})

test('같은 분, 코드, 등급, 장비 레벨의 획득은 한 행으로 세고 하나라도 다르면 나눈다', () => {
  const { counts } = store([
    acquired('2026-07-18T12:00:00', '레전더리'),
    acquired('2026-07-18T12:00:00', '레전더리'),
    acquired('2026-07-18T12:00:00', '레전더리', 505, 'title'),
    acquired('2026-07-18T12:00:00', '레전더리', 504),
    acquired('2026-07-18T12:00:00', '레어'),
    acquired('2026-07-18T12:01:00', '레전더리')
  ])

  assert.deepEqual(
    counts.map(({ code, occurredAt, itemRarity, equipmentLevel, count }) => ({
      code,
      occurredAt,
      itemRarity,
      equipmentLevel,
      count
    })),
    [
      {
        code: 505,
        occurredAt: at('2026-07-18T12:00:00'),
        itemRarity: '레전더리',
        equipmentLevel: 115,
        count: 2
      },
      {
        code: 505,
        occurredAt: at('2026-07-18T12:00:00'),
        itemRarity: '레전더리',
        equipmentLevel: 1,
        count: 1
      },
      {
        code: 504,
        occurredAt: at('2026-07-18T12:00:00'),
        itemRarity: '레전더리',
        equipmentLevel: 115,
        count: 1
      },
      {
        code: 505,
        occurredAt: at('2026-07-18T12:00:00'),
        itemRarity: '레어',
        equipmentLevel: 115,
        count: 1
      },
      {
        code: 505,
        occurredAt: at('2026-07-18T12:01:00'),
        itemRarity: '레전더리',
        equipmentLevel: 115,
        count: 1
      }
    ]
  )
})

test('장비 레벨은 사전의 장비 종류에만 두고, 중천 전이나 사전에 없거나 장비가 아니면 0이다', () => {
  const { counts } = store([
    acquired('2026-07-18T12:00:00', '레전더리', 505, 'fusion'),
    acquired('2026-07-18T12:01:00', '레전더리', 505, 'missing'),
    acquired('2024-07-18T12:00:00', '레전더리', 505, 'armor')
  ])

  assert.deepEqual(
    counts.map(({ equipmentLevel }) => equipmentLevel),
    [0, 0, 0]
  )
})

test('서약 획득은 기록의 등급 대신 사전의 등급으로 가르고, 사전에 없으면 기록의 등급을 쓴다', () => {
  const { items, counts } = store([
    acquired('2026-07-18T12:00:00', '레어', 554, 'crafted-primeval'),
    acquired('2026-07-18T12:01:00', '레어', 554, 'crafted-legendary'),
    acquired('2026-07-18T12:02:00', '레전더리', 556, 'missing')
  ])

  assert.deepEqual(
    items.map(({ itemId }) => itemId),
    ['crafted-primeval']
  )
  assert.deepEqual(
    counts.map(({ code, itemRarity, equipmentLevel }) => ({ code, itemRarity, equipmentLevel })),
    [
      { code: 554, itemRarity: '레전더리', equipmentLevel: 0 },
      { code: 556, itemRarity: '레전더리', equipmentLevel: 0 }
    ]
  )
})
