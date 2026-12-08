import assert from 'node:assert/strict'
import test from 'node:test'
import {
  platinumLevelOf,
  platinumSlotItemsOf,
  platinumWeaponAvatarsOf
} from '@dfragon/lib/platinum-items'

const MALE_SLAYER = '41f1cdc2ff58bb5fdc287be0db2a8df3'

test('이름 끝의 [NLv]만 플래티넘 레벨로 읽는다', () => {
  assert.equal(platinumLevelOf('프로스트의 전설 플래티넘[40Lv]'), 40)
  assert.equal(platinumLevelOf('철쇄아[A타입][100Lv]'), 100)
  assert.equal(platinumLevelOf('운명을 담는 재단사'), null)
  assert.equal(platinumLevelOf('아글라오페[25~30Lv]'), null)
})

test('칭호와 크리쳐는 레벨만 다른 같은 아이템을 레벨 순서로 준다', () => {
  const titles = platinumSlotItemsOf('title', '프로스트의 전설 플래티넘[40Lv]')
  const levels = titles.map(({ level }) => level)

  assert.deepEqual(levels, [30, 35, 40, 45, 50, 60, 70, 75, 80, 85, 95, 100])
  assert.equal(titles[7].itemName, '프로스트의 전설 플래티넘[75Lv]')

  const creatures = platinumSlotItemsOf('creature', '운명을 담는 재단사 플래티넘')

  assert.deepEqual(creatures.at(-1), {
    level: 100,
    itemId: '32bd37c4da4101c1e0156998ac3103c8',
    itemName: '운명을 담는 재단사 플래티넘[100Lv]'
  })
})

test('레벨이 없는 아이템과 표에 없는 이름은 고를 레벨이 없다', () => {
  assert.deepEqual(platinumSlotItemsOf('creature', '운명을 담는 재단사'), [])
  assert.deepEqual(platinumSlotItemsOf('title', 'constructor'), [])
  assert.deepEqual(platinumWeaponAvatarsOf('없는 직업'), [])
})

test('무기 아바타는 직업의 레벨별 레어 무기 클론 아바타를 준다', () => {
  const avatars = platinumWeaponAvatarsOf(MALE_SLAYER)
  const levels = avatars.map(({ level }) => level)

  assert.deepEqual(levels, [40, 45, 60, 70, 75, 80])
  assert.ok(
    avatars.every(({ itemName, level }) => itemName === `레어 무기 클론 아바타[${level}Lv]`)
  )
})
