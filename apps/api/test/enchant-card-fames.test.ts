import assert from 'node:assert/strict'
import test from 'node:test'
import { enchantCardFame, indexEnchantCards } from '../src/domain/equipment-simulation/index.js'
import { TEST_ENCHANT_CARDS } from './fixtures/enchant-cards.js'

const CARDS = indexEnchantCards(TEST_ENCHANT_CARDS)
const SUPPORT_ATTACK = {
  status: [
    { name: '물리 공격력', value: 110 },
    { name: '마법 공격력', value: 110 },
    { name: '독립 공격력', value: 110 }
  ]
}
const SHOULDER_CRITICAL = [
  { name: '힘', value: 35 },
  { name: '지능', value: 35 },
  { name: '물리 크리티컬 히트', value: '5%' },
  { name: '마법 크리티컬 히트', value: '5%' }
]
// 반지의 모든 속성 강화 25는 검은 마물의 편린 카드(130)와 모사꾼 체셔 카드(156)가 같은 옵션이다.
const RING_ALL_ELEMENT = { status: [{ name: '모든 속성 강화', value: 25 }] }

test('옵션이 같은 카드가 모두 같은 명성이면 그 명성이다', () => {
  assert.equal(enchantCardFame(CARDS, 'SUPPORT', SUPPORT_ATTACK, null), 178)
})

test('옵션 순서와 % 표기가 달라도 같은 카드로 찾는다', () => {
  const reordered = SHOULDER_CRITICAL.toReversed().map(({ name, value }) => ({
    name,
    value: Number.parseFloat(String(value))
  }))

  assert.equal(enchantCardFame(CARDS, 'SHOULDER', { status: SHOULDER_CRITICAL }, null), 156)
  assert.equal(enchantCardFame(CARDS, 'SHOULDER', { status: reordered }, null), 156)
})

test('보조무기에 바른 카드는 무기 카드로 찾는다', () => {
  const enchant = { status: [{ name: '암속성강화', value: 13 }] }

  assert.equal(enchantCardFame(CARDS, 'SUPPORT_WEAPON', enchant, null), 156)
})

test('옵션이 같은데 명성이 다른 카드는 이름 없이 정하지 못하고, 고른 카드 이름으로 정한다', () => {
  assert.equal(enchantCardFame(CARDS, 'RING', RING_ALL_ELEMENT, null), null)
  assert.equal(enchantCardFame(CARDS, 'RING', RING_ALL_ELEMENT, '모사꾼 체셔 카드'), 156)
  assert.equal(enchantCardFame(CARDS, 'RING', RING_ALL_ELEMENT, '검은 마물의 편린 카드'), 130)
})

test('마법부여가 없으면 0이고, 표에 없는 옵션이거나 그 옵션 행에 고른 이름도 이름 없는 행도 없으면 null이다', () => {
  assert.equal(enchantCardFame(CARDS, 'RING', undefined, null), 0)
  assert.equal(enchantCardFame(CARDS, 'RING', { status: [] }, null), 0)
  assert.equal(
    enchantCardFame(CARDS, 'RING', { status: [{ name: '모든 속성 강화', value: 999 }] }, null),
    null
  )
  assert.equal(enchantCardFame(CARDS, 'RING', RING_ALL_ELEMENT, '정직한 픽툼 카드'), null)
})

// 게임 데이터에서 이름을 찾지 못한 카드는 표에 이름 없는 행으로 있다.
test('그 옵션 행에 고른 카드 이름이 없으면 같은 옵션의 이름 없는 행에서 찾는다', () => {
  assert.equal(
    enchantCardFame(CARDS, 'SHOULDER', { status: SHOULDER_CRITICAL }, '이름 없는 카드'),
    156
  )
})

// 반지의 모든 속성 강화 26은 이름 없는 행 130, 156과 검은 마물의 편린 카드 156이 있다.
test('그 옵션 행에 고른 카드 이름이 있으면 이름 없는 행은 보지 않는다', () => {
  const allElement26 = { status: [{ name: '모든 속성 강화', value: 26 }] }

  assert.equal(enchantCardFame(CARDS, 'RING', allElement26, '검은 마물의 편린 카드'), 156)
})
