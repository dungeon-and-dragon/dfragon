import assert from 'node:assert/strict'
import test from 'node:test'
import { equipmentSets, oathSets } from '@dfragon/lib/equipment-variants'
import {
  isOathSetOption,
  oathSetOptionOf,
  selectableOathSetOptions
} from '@dfragon/lib/oath-set-options'

const GOLD_OATH = 16203
const GOLD_EQUIPMENT = '7f788a703a87d783079b41d0fe6448c9'
const PURIFY_EQUIPMENT = '11f7d203a05ea6f13300c0facb39f11e'
const GOLD_OPTIONS = ['황금 : 끝나지 않는 꿈', '황금 : 황금의 세계', '황금 : 숭배하라, 세상의 왕을']

test('고를 수 있는 서약 세트마다 짝이 되는 장비 세트 하나에서만 선택지 셋을 고른다', () => {
  const equipmentSetIds = equipmentSets().map(({ setItemId }) => setItemId)

  for (const { setId, name } of oathSets()) {
    const matching = equipmentSetIds.filter(
      (equipmentSetId) => selectableOathSetOptions(setId, equipmentSetId).length === 3
    )

    assert.equal(matching.length, 1, name)
  }
})

test('장비 세트와 서약 세트가 같으면 선택지 셋을, 다르면 가운데 선택지만 고를 수 있다', () => {
  assert.deepEqual(selectableOathSetOptions(GOLD_OATH, GOLD_EQUIPMENT), GOLD_OPTIONS)
  assert.deepEqual(selectableOathSetOptions(GOLD_OATH, PURIFY_EQUIPMENT), ['황금 : 황금의 세계'])
  assert.deepEqual(selectableOathSetOptions(GOLD_OATH, null), ['황금 : 황금의 세계'])
  assert.deepEqual(selectableOathSetOptions(1, GOLD_EQUIPMENT), [])
})

test('먼저 적은 고를 수 있는 선택지를 쓰고, 없으면 가운데 선택지를 쓴다', () => {
  const [first, middle, last] = GOLD_OPTIONS

  assert.equal(oathSetOptionOf(GOLD_OATH, GOLD_EQUIPMENT, [last, first]), last)
  assert.equal(oathSetOptionOf(GOLD_OATH, GOLD_EQUIPMENT, [null, first]), first)
  assert.equal(oathSetOptionOf(GOLD_OATH, GOLD_EQUIPMENT, ['정화 : 혼돈', undefined]), middle)
  assert.equal(oathSetOptionOf(GOLD_OATH, PURIFY_EQUIPMENT, [last, first]), middle)
  assert.equal(oathSetOptionOf(1, GOLD_EQUIPMENT, [first]), null)
})

test('서약 세트 선택지 이름만 받는다', () => {
  assert.equal(isOathSetOption('황금 : 황금의 세계'), true)
  assert.equal(isOathSetOption('황금'), false)
})
