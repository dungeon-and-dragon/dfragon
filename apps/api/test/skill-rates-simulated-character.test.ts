import assert from 'node:assert/strict'
import test from 'node:test'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { readEngineInput } from '@dfragon/server-core/test/score-fixtures.js'
import { simulatedCharacter } from '../src/domain/skill-rates/index.js'

type Section = { equipment: CharacterPayload[]; setItemInfo: CharacterPayload[] }
type OathSection = { oath: { setInfo?: CharacterPayload } }

const original = readEngineInput('dealer-blade')
const wornEquipment = original.equipment as unknown as Section

function simulatedOf(input: ScoreEngineInput): ScoreEngineInput {
  const simulated = simulatedCharacter(input)
  assert.ok(simulated)

  return simulated
}

function oathSetInfoOf(character: ScoreEngineInput): CharacterPayload | undefined {
  return (character.oath as unknown as OathSection).oath.setInfo
}

// 서약 본체를 그 세트의 태초 본체로, 발키리 결정 8개(0~7번 칸)를 그 세트의 희미한 결정으로 바꾼다.
function oathMovedTo(body: string, crystal: string, crystalName: string): ScoreEngineInput {
  const crystals = Array.from({ length: 8 }, (_, slotNo) => ({
    slotNo,
    itemId: crystal,
    itemName: crystalName,
    tune: { level: 0, setPoint: 85 }
  }))

  return {
    ...original,
    simulation: { equipment: [], oath: { info: { itemId: body }, crystal: crystals } }
  }
}

function wornSlot(slotId: string): CharacterPayload {
  const slot = wornEquipment.equipment.find((item) => item.slotId === slotId)
  assert.ok(slot)

  return slot
}

test('simulation이 없으면 원본 캐릭터 그대로다', () => {
  assert.deepEqual(simulatedCharacter(original), original)
})

// 표본은 칠흑의 정화 세트 1945점에 서약(1470점)에서 605점을 끌어와 장비 태초, 서약 865점(레어 Ⅱ)이다.
// 신발 조율 포인트를 125에서 25로 내리면 장비 1845점이라 705점을 끌어와 여전히 태초이고, 서약은 765점(레어 Ⅰ)이 된다.
test('바꾼 장비를 같은 슬롯에 넣고, 장비 세트와 서약 세트 등급을 바꾼 세트 포인트로 다시 정한다', () => {
  const shoes = { ...wornSlot('SHOES'), itemName: '바꾼 신발', tune: [{ level: 0, setPoint: 25 }] }

  const simulated = simulatedOf({ ...original, simulation: { equipment: [shoes] } })

  const equipment = simulated.equipment as unknown as Section
  assert.deepEqual(
    equipment.equipment.find((item) => item.slotId === 'SHOES'),
    shoes
  )
  assert.equal(equipment.equipment.length, wornEquipment.equipment.length)
  assert.deepEqual(
    equipment.setItemInfo.map(({ setItemId, setItemRarityName }) => [setItemId, setItemRarityName]),
    [['11f7d203a05ea6f13300c0facb39f11e', '태초']]
  )
  const setInfo = oathSetInfoOf(simulated)
  assert.equal(setInfo?.setId, 16209)
  assert.equal(setInfo?.setOptionName, '발키리 : 천벌의 날개')
  assert.equal(setInfo?.setRarityName, '레어 Ⅰ')
  assert.equal('simulation' in simulated, false)
})

test('원본에 없는 슬롯의 장비는 더하고, 크리쳐는 통째로 바꾼다', () => {
  const added = { slotId: 'ADDED', itemName: '더한 아이템' }
  const creature = { itemId: 'creature', itemName: '바꾼 크리쳐' }

  const simulated = simulatedOf({
    ...original,
    simulation: { equipment: [added], creature }
  })

  const equipment = simulated.equipment as unknown as Section
  assert.deepEqual(equipment.equipment.at(-1), added)
  assert.deepEqual((simulated.creature as { creature: unknown }).creature, creature)
})

// 무기를 뺀 11부위 조율 포인트를 모두 25로 내리면 장비 275점에 서약 1470점을 모두 끌어와 1745점(레전더리 Ⅱ)이고, 서약은 0점이라
// 세트 효과가 없다.
test('장비 세트가 태초에 못 미치면 등급을 낮추고, 서약 포인트를 모두 넘기면 서약 세트를 지운다', () => {
  const lowered = wornEquipment.equipment
    .filter((slot) => slot.slotId !== 'WEAPON' && Array.isArray(slot.tune))
    .map((slot) => ({ ...slot, tune: [{ level: 0, setPoint: 25 }] }))

  const simulated = simulatedOf({ ...original, simulation: { equipment: lowered } })

  const equipment = simulated.equipment as unknown as Section
  assert.deepEqual(
    equipment.setItemInfo.map(({ setItemRarityName }) => setItemRarityName),
    ['레전더리 Ⅱ']
  )
  assert.equal(oathSetInfoOf(simulated), undefined)
})

test('서약 세트를 장비 세트와 다른 세트로 옮기면 두 세트가 다를 때 고를 수 있는 선택지를 쓴다', () => {
  const simulated = simulatedOf(
    oathMovedTo(
      '72adf78e645d9a821b9adcc98ef00044',
      '5a984f4a7e3e3d7360c183b95b6546bb',
      '그림자 : 희미한 광휘 결정'
    )
  )

  assert.deepEqual(oathSetInfoOf(simulated), {
    setId: 16201,
    setOptionName: '그림자 : 죽음의 형상',
    setRarityName: '레어 Ⅱ'
  })
})

test('서약 세트를 장비 세트와 같은 세트로 옮기면 선택지를 알 수 없어 null이다', () => {
  const simulated = simulatedCharacter(
    oathMovedTo(
      'd2dc93ebab431b6edd1680f87d118b59',
      '740e1216085bdf18271d23072fe6bf4c',
      '정화 : 희미한 광휘 결정'
    )
  )

  assert.equal(simulated, null)
})

// 서약 본체와 결정 0~7번 칸을 장비와 같은 정화 세트로 둔 착용 캐릭터다.
function purifyOathWorn(setOptionName: string): ScoreEngineInput {
  const purify = oathMovedTo(
    'd2dc93ebab431b6edd1680f87d118b59',
    '740e1216085bdf18271d23072fe6bf4c',
    '정화 : 희미한 광휘 결정'
  )
  const wornOath = (
    original.oath as unknown as { oath: { crystal: CharacterPayload[] } & CharacterPayload }
  ).oath
  const purifyCrystals = wornOath.crystal.map((crystal) => {
    const moved = purify.simulation?.oath?.crystal?.find(({ slotNo }) => slotNo === crystal.slotNo)

    if (moved !== undefined) {
      return moved
    }

    return crystal
  })

  return {
    ...original,
    oath: {
      ...original.oath,
      oath: {
        ...wornOath,
        info: purify.simulation?.oath?.info,
        crystal: purifyCrystals,
        setInfo: { setId: 16205, setOptionName, setRarityName: '레어 Ⅱ' }
      }
    }
  }
}

const tunedPurifyCrystal = {
  slotNo: 0,
  itemId: '740e1216085bdf18271d23072fe6bf4c',
  tune: { level: 1, setPoint: 95 }
}

test('장비 세트와 같은 서약 세트를 그대로 두면 고른 선택지를 그대로 쓴다', () => {
  const worn = purifyOathWorn('정화 : 심연의 타락')

  const simulated = simulatedOf({
    ...worn,
    simulation: { equipment: [], oath: { crystal: [tunedPurifyCrystal] } }
  })

  const setInfo = oathSetInfoOf(simulated)
  assert.equal(setInfo?.setId, 16205)
  assert.equal(setInfo?.setOptionName, '정화 : 심연의 타락')
})

// 착용 때 장비 세트가 발키리라 서약 정화 세트가 다른 세트일 때의 선택지를 쓰다가, 바꾼 뒤 두 세트가 모두 정화가 된다.
test('장비 세트와 서약 세트가 새로 같아지면 선택지를 알 수 없어 null이다', () => {
  const worn = purifyOathWorn('정화 : 찬란한 정화')
  const valkyrieSet = { setItemId: '854dc8c01b1bc231e132dae5df3c52bc', setItemRarityName: '태초' }
  const equipment = { ...worn.equipment, setItemInfo: [valkyrieSet] }

  const simulated = simulatedCharacter({
    ...worn,
    equipment,
    simulation: { equipment: [], oath: { crystal: [tunedPurifyCrystal] } }
  })

  assert.equal(simulated, null)
})

test('버프 강화 레벨이나 스위칭 장비 수를 바꾸면 계산하지 않아 null이다', () => {
  for (const buff of [{ level: 40 }, { switchingEquipment: 3 }]) {
    assert.equal(simulatedCharacter({ ...original, simulation: { equipment: [], buff } }), null)
  }
})
