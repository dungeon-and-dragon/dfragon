// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { conversionPricesFixture } from '#pages/character-simulator/api/conversion-prices.fixture'
import {
  AURA_FINAL,
  DEALER_AMULET_FINAL,
  DEALER_JACKET_FINAL,
  DEALER_PANTS_BARRACKS,
  DEALER_PANTS_ORB,
  DEALER_PANTS_WORN,
  loadedEnchantOptions
} from '#pages/character-simulator/api/enchant-options.fixture'
import { changeInBulk } from './simulator-bulk'
import { simulatorDiffOf } from './simulator-diff'
import { NO_CHANGES, simulatorReducer, toEquipmentSet, toSimulatorRows } from './simulator-draft'
import { toSimulatorOath } from './simulator-oath'

const detail = characterDetailFixture('dealer')
const rows = toSimulatorRows(detail, loadedEnchantOptions)
const slots = rows.flatMap((row) => (row.kind === 'equipment' ? [row.slot] : []))
const jacket = slots.find(({ slotId }) => slotId === 'JACKET')!
const pants = slots.find(({ slotId }) => slotId === 'PANTS')!
const amulet = slots.find(({ slotId }) => slotId === 'AMULET')!
const oath = toSimulatorOath(detail)
const equipmentSet = toEquipmentSet(detail)
const context = {
  wornRows: rows,
  wornOath: oath,
  equipmentSet,
  avatarPresetAvailable: true,
  switching: null
}

it('축성 하나를 잠식으로 바꾸면 나머지 10부위의 실제 이름 변경과 별도로 수정한 증폭을 구분한다', () => {
  const variant = jacket.variants.find(({ variant }) => variant?.kind === '잠식')!
  const broken = simulatorReducer(NO_CHANGES, {
    type: 'change',
    slot: jacket,
    draft: { variantId: variant.id }
  })
  const changed = simulatorReducer(broken, {
    type: 'change',
    slot: pants,
    draft: { reinforce: 15, amplified: true }
  })
  const diff = simulatorDiffOf(context, changed)
  expect(diff.direct).toMatchObject([
    {
      kind: 'item',
      slotId: 'JACKET',
      before: { itemName: '긍휼 속 자비의 상의' },
      after: { itemName: variant.name }
    },
    { kind: 'reinforce', slotId: 'PANTS', after: { reinforce: 15, amplified: true } }
  ])
  expect(diff.automatic).toHaveLength(10)
  expect(diff.automatic).toContainEqual(
    expect.objectContaining({ kind: 'item', slotId: 'PANTS', reason: 'consecration' })
  )
  expect(diff.cost).toEqual({ gold: 0, currencies: [], unknown: 0 })
})

it('장비 세트와 서약 세트의 변경은 직접, 옮긴 11부위와 본체, 결정 11칸은 자동으로 센다', () => {
  const switched = simulatorReducer(NO_CHANGES, {
    type: 'equipmentSet',
    rows,
    equipmentSet,
    setItemId: '3af7c961e7d8cd8b5b42c5f82af2a0ad'
  })
  const changed = simulatorReducer(switched, { type: 'oathSet', oath, setId: 16201 })
  const diff = simulatorDiffOf(context, changed)
  expect(diff.direct.map(({ kind }) => kind)).toEqual(['equipmentSet', 'oathSet'])
  expect(diff.automatic.filter(({ kind }) => kind === 'item')).toHaveLength(11)
  expect(diff.automatic.filter(({ kind }) => kind === 'crystal')).toHaveLength(11)
  expect(diff.automatic).toContainEqual(
    expect.objectContaining({ kind: 'oathBody', reason: 'set' })
  )
  expect(diff.automatic.every(({ reason }) => reason === 'set')).toBe(true)
})

it('착용 옵션과 같은 마법부여를 제외하고 가격, 재화, 시세 없는 선택지를 따로 센다', () => {
  const worn = simulatorReducer(NO_CHANGES, {
    type: 'change',
    slot: pants,
    draft: { enchantId: DEALER_PANTS_WORN }
  })
  expect(simulatorDiffOf(context, worn).direct).toEqual([])
  const top = simulatorReducer(worn, {
    type: 'change',
    slot: jacket,
    draft: { enchantId: DEALER_JACKET_FINAL }
  })
  const missing = simulatorReducer(top, {
    type: 'change',
    slot: amulet,
    draft: { enchantId: DEALER_AMULET_FINAL }
  })
  const orb = simulatorReducer(missing, {
    type: 'change',
    slot: pants,
    draft: { enchantId: DEALER_PANTS_ORB }
  })
  const withAura = { ...orb, slotItems: { aura: AURA_FINAL } }
  expect(simulatorDiffOf(context, withAura).cost).toMatchObject({
    gold: 62_299_990,
    currencies: [{ currencyName: '합성 교환 주화', count: 120 }],
    unknown: 1
  })
  const alternatives = simulatorReducer(withAura, {
    type: 'change',
    slot: pants,
    draft: { enchantId: DEALER_PANTS_BARRACKS }
  })
  expect(simulatorDiffOf(context, alternatives).cost).toEqual({
    gold: 62_348_878,
    currencies: [],
    unknown: 1
  })
})

it('흑아로 바꾼 부위마다 변환서를 한 장씩 계산하며 가격이 없으면 미확인으로 센다', () => {
  const changes = changeInBulk(NO_CHANGES, { kind: 'item', grade: '흑아' }, { rows, oath })
  expect(simulatorDiffOf(context, changes, conversionPricesFixture.conversions).cost).toEqual({
    gold: 36_900_000,
    currencies: [],
    unknown: 0
  })
  expect(simulatorDiffOf(context, changes).cost.unknown).toBe(3)
})
