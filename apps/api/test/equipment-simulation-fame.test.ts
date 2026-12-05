import assert from 'node:assert/strict'
import test from 'node:test'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreSimulationInput } from '@dfragon/server-core/domain/score/index.js'
import { readEngineInput } from '@dfragon/server-core/test/score-fixtures.js'
import {
  appliedSimulation,
  type CardFameOf,
  enchantCardFame,
  indexEnchantCards,
  records,
  simulatedFame
} from '../src/domain/equipment-simulation/index.js'
import { countsAmplify } from '../src/domain/equipment-simulation/fame-tables.js'
import { TEST_ENCHANT_CARDS } from './fixtures/enchant-cards.js'

// 표본은 귀검사(여) 眞 블레이드(직업 분류 3), 착용 명성 77,045, 장비 세트 2550점, 서약 세트 865점, 안개 융화 100단계다.
const { simulation: _none, ...worn } = readEngineInput('dealer-blade')
const WORN_FAME = 77_045
const wornSlots = (worn.equipment as unknown as { equipment: CharacterPayload[] }).equipment

const CARDS = indexEnchantCards(TEST_ENCHANT_CARDS)
const cardFameOf: CardFameOf = (slotId, enchant, cardName) =>
  enchantCardFame(CARDS, slotId, enchant, cardName)

const noCards: CardFameOf = () => {
  throw new Error('카드를 바꾸지 않았는데 카드 명성을 찾았다')
}

function wornSlot(slotId: string): CharacterPayload {
  const slot = wornSlots.find((item) => item.slotId === slotId)
  assert.ok(slot)

  return slot
}

function fameOf(simulation: ScoreSimulationInput, cardFameOf: CardFameOf = noCards) {
  return simulatedFame(appliedSimulation(worn, simulation), cardFameOf)
}

test('바꾼 것이 없으면 착용 명성 그대로다', () => {
  assert.equal(fameOf({ equipment: [] }), WORN_FAME)
})

// 115레벨 에픽 방어구의 누적 명성은 관측표로 강화 10단계 77, 증폭 10단계 85다.
test('115레벨 에픽 장비의 강화, 증폭 단계를 바꾸면 관측한 누적 명성만큼 바뀐다', () => {
  const ring = wornSlot('RING')
  const reinforced = { ...ring, reinforce: 10 }
  const amplified = { ...ring, reinforce: 10, amplificationName: '차원의 힘' }

  assert.equal(fameOf({ equipment: [reinforced] }), WORN_FAME + 77)
  assert.equal(fameOf({ equipment: [amplified] }), WORN_FAME + 85)
})

// 직업 분류 3은 체력, 정신력, 힘 증폭만 증폭으로 세고, 지능 증폭은 강화로 센다. 운영 값의 맞지 않는 스탯 11쌍이 모두 강화였다.
test('직업에 맞지 않는 스탯의 증폭은 강화로 센다', () => {
  const ring = { ...wornSlot('RING'), reinforce: 10, amplificationName: '차원의 지능' }

  assert.equal(fameOf({ equipment: [ring] }), WORN_FAME + 77)
})

// 표본 무기의 재련을 빼고 12강으로 두면 무기 명성은 강화, 증폭 누적값만으로 정해진다.
test('무기도 직업에 맞지 않는 스탯의 증폭은 강화로 센다', () => {
  const weapon = { ...wornSlot('WEAPON'), refine: 0 }
  const character = { ...worn, equipment: { ...worn.equipment, equipment: [weapon] } }
  const fameWith = (amplificationName: string | null) =>
    simulatedFame(
      appliedSimulation(character, {
        equipment: [{ ...weapon, reinforce: 12, amplificationName }]
      }),
      noCards
    )

  const reinforced = fameWith(null)

  assert.notEqual(reinforced, null)
  assert.equal(fameWith('차원의 지능'), reinforced)
  assert.notEqual(fameWith('차원의 힘'), reinforced)
})

test('무기와 귀걸이는 직업 분류 7이면 맞지 않는 스탯도 증폭으로 센다', () => {
  assert.equal(countsAmplify([7], '힘', 'WEAPON'), true)
  assert.equal(countsAmplify([7], '힘', 'EARRING'), true)
  assert.equal(countsAmplify([7], '힘', 'RING'), false)
  assert.equal(countsAmplify([3], '지능', 'WEAPON'), false)
})

// Neople jobGrowId는 앞 8자리로 전직 번호를 가린다.
const GROW_IDS = { 1: '37495b94', 3: '6d459bc7' } as const

function withJob(jobName: string, grow: keyof typeof GROW_IDS) {
  const jobGrowId = `${GROW_IDS[grow]}${'0'.repeat(24)}`

  return { ...worn, status: { ...worn.status, jobName, jobGrowId } }
}

function jobFameOf(character: ReturnType<typeof withJob>, slots: CharacterPayload[]) {
  return simulatedFame(appliedSimulation(character, { equipment: slots }), noCards)
}

// 표본 무기는 재련 8단계다. 재련은 직업 분류가 3, 4인 캐릭터만 센다. 드래고니안 랜서는 분류 2, 크루세이더(남)는 보정 뒤 분류 4다.
// 운영 값 63쌍이 모두 이 규칙과 맞는다.
test('재련은 직업 분류가 3, 4인 캐릭터만 센다', () => {
  const weapon = { ...wornSlot('WEAPON'), reinforce: 14 }
  const blade = fameOf({ equipment: [weapon] })
  const dragonianLancer = jobFameOf(withJob('마창사', 3), [weapon])
  const crusader = jobFameOf(withJob('프리스트(남)', 1), [weapon])
  const swordMaster = jobFameOf(withJob('귀검사(남)', 1), [weapon])

  assert.notEqual(swordMaster, null)
  assert.notEqual(blade, swordMaster)
  assert.equal(dragonianLancer, swordMaster)
  assert.equal(crusader, blade)
})

// 스트리트파이터는 컨버전 상태에 따라 분류 1, 2가 되는데 둘 다 재련을 세지 않는다. 분류 1인 소드마스터와 같다.
test('분류가 갈리는 전직도 모든 분류가 재련을 세지 않으면 재련을 빼고 센다', () => {
  const weapon = { ...wornSlot('WEAPON'), reinforce: 14 }
  const streetFighter = jobFameOf(withJob('격투가(여)', 3), [weapon])
  const swordMaster = jobFameOf(withJob('귀검사(남)', 1), [weapon])

  assert.notEqual(streetFighter, null)
  assert.equal(streetFighter, swordMaster)
  assert.notEqual(streetFighter, fameOf({ equipment: [weapon] }))
})

// 스트리트파이터는 분류 1이면 힘, 2면 지능 증폭을 증폭으로 세고, 체력, 정신력은 어느 분류든 증폭으로 센다.
test('분류가 갈리는 전직은 분류마다 다르게 세는 스탯의 증폭만 정하지 못한다', () => {
  const ring = wornSlot('RING')
  const streetFighter = withJob('격투가(여)', 3)

  assert.equal(
    jobFameOf(streetFighter, [{ ...ring, reinforce: 10, amplificationName: '차원의 힘' }]),
    null
  )
  assert.equal(
    jobFameOf(streetFighter, [{ ...ring, reinforce: 10, amplificationName: '차원의 체력' }]),
    WORN_FAME + 85
  )
})

// 보조무기 슬롯에는 나이트 방패나 광검이 들어가는데, 운영 값에서 이 슬롯만 바뀐 116쌍의 명성이 모두 그대로였다.
test('보조무기 슬롯은 아이템, 강화, 조율, 카드를 바꿔도 명성이 그대로다', () => {
  const weapon = wornSlot('WEAPON')
  const support = { ...weapon, slotId: 'SUPPORT_WEAPON', slotName: '보조무기' }
  const character = {
    ...worn,
    equipment: { ...worn.equipment, equipment: [...wornSlots, support] }
  }
  const changed = {
    ...support,
    itemId: 'unknown-support',
    reinforce: 12,
    tune: [{ level: 3 }],
    enchant: { status: [{ name: '모든 속성 강화', value: 999 }] }
  }
  const applied = appliedSimulation(character, { equipment: [changed] })

  assert.equal(
    simulatedFame(applied, () => null),
    WORN_FAME
  )
})

test('장비를 바꾸면 두 아이템의 명성 차이를 더한다', () => {
  const ring = { ...wornSlot('RING'), itemId: 'swapped-ring' }
  const items = { ...worn.items, 'swapped-ring': { fame: 1_600 } }
  const applied = appliedSimulation({ ...worn, items }, { equipment: [ring] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME + 1_600 - 1_300)
})

// 신발 조율 포인트를 125에서 25로 내리면 장비 세트는 서약에서 100점을 더 끌어와 2550점 그대로이고, 서약 세트는 865점에서
// 765점이 된다. 가호 명성은 850점 1,810에서 750점 1,650 구간의 765점 1,650으로 내려가고, 서약 세트 명성은 1070점 이하라 0이다.
test('세트 포인트가 바뀌면 장비 세트, 서약 세트, 가호 명성을 바뀐 포인트로 다시 센다', () => {
  const shoes = { ...wornSlot('SHOES'), tune: [{ level: 0, setPoint: 25 }] }

  assert.equal(fameOf({ equipment: [shoes] }), WORN_FAME + 1_650 - 1_810)
})

test('115레벨 태초 무기는 조율 한 단계마다 500을 더한다', () => {
  const weapon = { ...wornSlot('WEAPON'), itemRarity: '태초', itemName: '태초의 별 - 소검' }
  const primeval = { ...worn, equipment: { ...worn.equipment, equipment: [weapon] } }
  const tuned = { ...weapon, tune: [{ level: 2 }] }

  const applied = appliedSimulation(primeval, { equipment: [tuned] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME + 1_000)
})

// 착용 무기에 명성을 모르는 조율이 있어도 조율 단계를 그대로 두면 조율 명성은 상쇄된다.
test('태초가 아닌 무기의 조율을 그대로 두고 강화만 바꾸면 조율이 없는 무기와 같은 만큼 바뀐다', () => {
  const weapon = wornSlot('WEAPON')
  const tuned = { ...weapon, tune: [{ level: 1 }] }
  const tunedCharacter = { ...worn, equipment: { ...worn.equipment, equipment: [tuned] } }
  const bareCharacter = { ...worn, equipment: { ...worn.equipment, equipment: [weapon] } }

  const tunedFame = simulatedFame(
    appliedSimulation(tunedCharacter, { equipment: [{ ...tuned, reinforce: 14 }] }),
    noCards
  )
  const bareFame = simulatedFame(
    appliedSimulation(bareCharacter, { equipment: [{ ...weapon, reinforce: 14 }] }),
    noCards
  )

  assert.notEqual(bareFame, WORN_FAME)
  assert.equal(tunedFame, bareFame)
})

function tunedFame(weapon: CharacterPayload, level: number) {
  const character = { ...worn, equipment: { ...worn.equipment, equipment: [weapon] } }
  const tuned = { ...weapon, tune: [{ level }] }

  return simulatedFame(appliedSimulation(character, { equipment: [tuned] }), noCards)
}

// 115레벨 무기의 조율 누적 명성은 레어, 유니크 그룹이 300, 700, 1000이고 에픽, 레전더리, 태초 그룹이 500, 1000, 1500이다.
test('무기 조율 명성은 무기가 속한 그룹의 조율 단계별 누적값이다', () => {
  const weapon = wornSlot('WEAPON')
  const rare = { ...weapon, itemRarity: '레어', itemName: '백에 하나 나온다는 소검' }
  const legendary = { ...weapon, itemRarity: '레전더리', itemName: '전설 속의 전승 - 소검' }
  const named = { ...weapon, itemRarity: '레전더리', itemName: '대룡검 발뭉' }

  assert.equal(tunedFame(weapon, 1), WORN_FAME + 500)
  assert.equal(tunedFame(rare, 2), WORN_FAME + 700)
  assert.equal(tunedFame(legendary, 3), WORN_FAME + 1_500)
  assert.equal(tunedFame(named, 2), WORN_FAME + 1_000)
})

test('조율 명성 그룹에 들지 않는 무기는 조율해도 명성이 그대로다', () => {
  const weapon = wornSlot('WEAPON')
  const legendary = { ...weapon, itemRarity: '레전더리', itemName: '범작 금인도 아닌 무기' }
  const plague = { ...weapon, itemRarity: '태초', itemName: '검은 질병의 소검' }

  assert.equal(tunedFame(legendary, 3), WORN_FAME)
  assert.equal(tunedFame(plague, 3), WORN_FAME)
})

test('마법부여를 바꾸면 두 카드의 명성 차이를 더하고, 카드를 정하지 못하면 null이다', () => {
  const ring = wornSlot('RING')
  const enchanted = { ...ring, enchant: { status: [{ name: '모든 속성 강화', value: 25 }] } }
  const cardFames: CardFameOf = (slotId, enchant) => {
    assert.equal(slotId, 'RING')

    if (enchant === ring.enchant) {
      return 130
    }

    return 156
  }

  assert.equal(fameOf({ equipment: [enchanted] }, cardFames), WORN_FAME + 26)
  assert.equal(
    fameOf({ equipment: [enchanted] }, () => null),
    null
  )
})

// 폭투 드랙스 카드 3단계(독립 공격력 42)는 106이고, 착용 보조장비 카드(물리, 마법, 독립 공격력 110)는 178 카드 하나다.
test('고른 카드의 명성과 착용 카드의 명성 차이를 더한다', () => {
  const support = wornSlot('SUPPORT')
  const enchant = { status: [{ name: '독립 공격력', value: 42 }] }
  const applied = appliedSimulation(worn, { equipment: [{ ...support, enchant }] })
  const cardNames = new Map([['SUPPORT', '폭투 드랙스 카드']])

  assert.equal(simulatedFame(applied, cardFameOf, cardNames), WORN_FAME + 106 - 178)
})

test('착용 카드와 옵션이 같은 카드를 고르면 명성은 그대로다', () => {
  const support = wornSlot('SUPPORT')
  const applied = appliedSimulation(worn, { equipment: [support] })
  const cardNames = new Map([['SUPPORT', '장막 속의 클라디스 카드']])

  assert.equal(simulatedFame(applied, cardFameOf, cardNames), WORN_FAME)
})

// 착용 반지의 모든 속성 강화 26은 명성이 130, 156인 카드가 같은 옵션이라 착용 카드의 명성을 정하지 못한다.
test('착용 카드의 명성을 정하지 못하면 카드를 바꾼 뒤 명성은 null이다', () => {
  const ring = wornSlot('RING')
  const enchant = { status: [{ name: '모든 속성 강화', value: 25 }] }
  const applied = appliedSimulation(worn, { equipment: [{ ...ring, enchant }] })
  const cardNames = new Map([['RING', '모사꾼 체셔 카드']])

  assert.equal(simulatedFame(applied, cardFameOf, cardNames), null)
})

// 안개 융화 100단계 명성은 6,075이고, 서약이 영겁의 안개 서약일 때만 더한다. 영겁의 안개 서약은 아이템 명성이 0이고, 세트가
// 없는 655점이라 착용한 태초 발키리 서약(아이템 명성 6,315)과 서약 포인트가 같다.
test('서약 본체를 영겁의 안개 서약으로 바꾸면 본체 아이템 명성 대신 안개 융화 명성을 더한다', () => {
  const body = { itemId: 'ac0586536083d560b38659de8bc0c2b8', itemName: '영겁의 안개 서약' }
  const items = { ...worn.items, [body.itemId]: { fame: 0 } }
  const applied = appliedSimulation({ ...worn, items }, { equipment: [], oath: { info: body } })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME - 6_315 + 6_075)
})

// 해방 무기는 억압, 해방 아이템의 명성이 같고, 해방 수치 100의 명성 1,800과 50의 840만 다르다.
test('해방 무기의 해방 수치를 내리면 해방 표의 차이만큼 명성이 내려간다', () => {
  const weapon = { ...wornSlot('WEAPON'), weaponRelease: { value: 100 } }
  const released = { ...worn, equipment: { ...worn.equipment, equipment: [weapon] } }
  const pending = { ...weapon, weaponRelease: { value: 50 } }

  const applied = appliedSimulation(released, { equipment: [pending] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME + 840 - 1_800)
})

// 해방 무기 아이템의 명성은 12,700이고, 해방 수치 100의 명성 1,800을 더해 다른 태초 무기(14,500)와 같다.
test('해방 무기로 바꾸면 아이템 명성에 해방 수치 명성을 더한다', () => {
  const weapon = { ...wornSlot('WEAPON'), itemId: 'primeval-weapon', itemRarity: '태초' }
  const primeval = { ...worn, equipment: { ...worn.equipment, equipment: [weapon] } }
  const items = {
    ...worn.items,
    'primeval-weapon': { fame: 14_500 },
    'release-weapon': { fame: 12_700 }
  }
  const released = { ...weapon, itemId: 'release-weapon', weaponRelease: { value: 100 } }

  const applied = appliedSimulation({ ...primeval, items }, { equipment: [released] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME)
})

// 오라 아바타는 아이템 명성이 있어도 캐릭터 명성에 들어가지 않는다.
test('오라 아바타를 바꿔도 명성은 그대로다', () => {
  const [aura] = records(worn.avatar.avatar).filter(({ slotId }) => slotId === 'AURORA')
  assert.ok(aura)
  const swapped = { ...aura, itemId: 'swapped-aura' }
  const items = { ...worn.items, 'swapped-aura': { fame: 845 } }
  const applied = appliedSimulation({ ...worn, items }, { equipment: [], avatar: [swapped] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME)
})

test('같은 아이템의 강화만 바꾸면 아이템 상세에 명성이 없어도 강화 명성만큼 바뀐다', () => {
  const ring = wornSlot('RING')
  const items = Object.fromEntries(
    Object.entries(worn.items).filter(([itemId]) => itemId !== ring.itemId)
  )
  const applied = appliedSimulation({ ...worn, items }, { equipment: [{ ...ring, reinforce: 10 }] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME + 77)
})

const OTHER_SET = 'other-set'

function inOtherSet(slot: CharacterPayload): CharacterPayload {
  return { ...slot, setItemId: OTHER_SET }
}

// 목걸이, 팔찌, 반지, 마법석(860점)을 다른 세트로 옮기면 주 세트는 자기 1085점에 서약 1465점을 끌어와 2550점이고, 다른 세트도
// 서약 1465점을 함께 받아 2325점(18,500)이다. 마법석 조율 포인트를 40 올리면 다른 세트만 2365점(19,500)이 된다.
test('장비 세트가 둘 이상 켜지면 세트마다 등급 명성을 따로 센다', () => {
  const moved = ['AMULET', 'WRIST', 'RING', 'MAGIC_STON']
  const slots = wornSlots.map((slot) =>
    moved.includes(String(slot.slotId)) ? inOtherSet(slot) : slot
  )
  const twoSets = { ...worn, equipment: { ...worn.equipment, equipment: slots } }
  const stone = inOtherSet({ ...wornSlot('MAGIC_STON'), tune: [{ level: 0, setPoint: 255 }] })
  const applied = appliedSimulation(twoSets, { equipment: [stone] })

  assert.equal(simulatedFame(applied, noCards), WORN_FAME + 19_500 - 18_500)
})

// 목걸이, 반지, 마법석, 상의 조율 포인트(880점)를 0으로 내리면 서약에서 끌어올 포인트가 모자라 장비 세트가 2535점이 된다.
// 유일 장비의 세트 포인트 감점은 2550점 이상 0, 2100~2549점 100이라 유일 장비 하나에 100을 뺀다.
test('유일 장비를 낀 채 세트 포인트가 감점 구간으로 내려가면 유일 장비마다 감점을 뺀다', () => {
  const lowered = ['AMULET', 'RING', 'MAGIC_STON', 'JACKET'].map((slotId) => ({
    ...wornSlot(slotId),
    tune: [{ level: 0, setPoint: 0 }]
  }))
  const earring = { ...wornSlot('EARRING'), potency: { value: 0 } }
  const slots = wornSlots.map((slot) => (slot.slotId === 'EARRING' ? earring : slot))
  const withSole = { ...worn, equipment: { ...worn.equipment, equipment: slots } }
  const withoutSole = fameOf({ equipment: lowered })

  assert.ok(withoutSole !== null)
  assert.equal(
    simulatedFame(appliedSimulation(withSole, { equipment: [...lowered, earring] }), noCards),
    withoutSole - 100
  )
})

// 반지(조율 포인트 750점 미만)만 다른 세트로 옮기면 서약에서 넘어온 포인트로만 켜질 수 있어 세트별 포인트를 나누지 못한다.
test('세트별 포인트를 나누지 못해도 세트 구성을 바꾸지 않으면 다른 칸의 명성 차이를 더한다', () => {
  const ring = inOtherSet(wornSlot('RING'))
  const slots = wornSlots.map((slot) => (slot.slotId === 'RING' ? ring : slot))
  const character = { ...worn, equipment: { ...worn.equipment, equipment: slots } }
  const stone = { ...wornSlot('MAGIC_STON'), tune: [{ level: 0, setPoint: 255 }] }
  const reinforced = appliedSimulation(character, { equipment: [{ ...ring, reinforce: 10 }] })
  const stoneTuned = appliedSimulation(character, { equipment: [stone] })

  assert.equal(simulatedFame(reinforced, noCards), WORN_FAME + 77)
  assert.equal(simulatedFame(stoneTuned, noCards), null)
})
