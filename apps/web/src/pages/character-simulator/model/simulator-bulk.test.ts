// @vitest-environment jsdom
import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import { equipmentVariantsOf, oathVariantOf } from '@dfragon/lib/equipment-variants'
import { expect, it } from 'vitest'
import {
  DEALER_AMULET_FINAL,
  DEALER_EARRING_FINAL,
  DEALER_JACKET_FINAL,
  DEALER_PANTS_FINAL,
  loadedEnchantOptions
} from '#pages/character-simulator/api/enchant-options.fixture'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { type BulkChange, bulkStatusOf, changeInBulk } from './simulator-bulk'
import {
  draftOf,
  NO_CHANGES,
  rowsInEquipmentSet,
  type SimulatorChanges,
  type SimulatorSlot,
  simulatorReducer,
  toEquipmentSet,
  toSimulatorRows,
  variantChoiceOf
} from './simulator-draft'
import { crystalDraftOf, crystalItemOf, oathInSet, toSimulatorOath } from './simulator-oath'
import { encodeChanges, restoreChanges } from './simulator-share'

const ARMOR = ['JACKET', 'SHOULDER', 'PANTS', 'SHOES', 'WAIST'] as const
const ACCESSORIES = ['AMULET', 'WRIST', 'RING'] as const
const SPECIALS = ['SUPPORT', 'MAGIC_STON', 'EARRING'] as const
const ALL_BUT_WEAPON: readonly EnchantGradeSlot[] = [...ARMOR, ...ACCESSORIES, ...SPECIALS]
const SHADOW_SET = '3af7c961e7d8cd8b5b42c5f82af2a0ad'
const DIMENSION_SET = 'b9403caf99c157682d1d468d899e9aaa'
const DRAGON_OATH_SET = 16204

function targetOf(detail: CharacterDetailView, changes: SimulatorChanges = NO_CHANGES) {
  const rows = rowsInEquipmentSet(
    toSimulatorRows(detail, loadedEnchantOptions),
    changes.equipmentSet
  )

  const oath = oathInSet(toSimulatorOath(detail), changes.oath.set)

  return { rows, oath }
}

function bulk(
  detail: CharacterDetailView,
  changes: SimulatorChanges,
  ...bulks: BulkChange[]
): SimulatorChanges {
  return bulks.reduce(
    (current, change) => changeInBulk(current, change, targetOf(detail, current)),
    changes
  )
}

function statusOf(detail: CharacterDetailView, changes: SimulatorChanges, change: BulkChange) {
  return bulkStatusOf(change, targetOf(detail, changes), changes)
}

function slotsIn(detail: CharacterDetailView, changes: SimulatorChanges): SimulatorSlot[] {
  return targetOf(detail, changes).rows.flatMap((row) =>
    row.kind === 'equipment' ? [row.slot] : []
  )
}

function draftsIn(detail: CharacterDetailView, changes: SimulatorChanges) {
  return Object.fromEntries(
    slotsIn(detail, changes).map((slot) => {
      const draft = draftOf(slot, changes)
      const choice = variantChoiceOf(slot, draft.variantId)
      const variant = choice?.variant
      const item = `${variant?.rarity} ${variant?.kind}`

      return [slot.slotId, { ...draft, item, choice }]
    })
  )
}

function crystalsIn(detail: CharacterDetailView, changes: SimulatorChanges): string[] {
  return targetOf(detail, changes).oath.crystals.map((crystal) => {
    const { rarity } = crystalItemOf(crystal, changes.oath)
    const { tune } = crystalDraftOf(crystal, changes.oath)

    return `${rarity} ${tune}`
  })
}

const dealer = characterDetailFixture('dealer')
const buffer = characterDetailFixture('buffer')

it('에픽은 무기를 뺀 11부위를, 잠식과 축성은 방어구만, 흑아는 악세서리만 지금 세트의 그 장비로 바꾼다', () => {
  const epic = bulk(dealer, NO_CHANGES, { kind: 'item', grade: '에픽' })
  const mixed = bulk(dealer, epic, { kind: 'item', grade: '잠식' }, { kind: 'item', grade: '흑아' })
  const consecrated = bulk(dealer, mixed, { kind: 'item', grade: '축성' })
  const worn = draftsIn(dealer, NO_CHANGES)
  const epicDrafts = draftsIn(dealer, epic)
  const mixedDrafts = draftsIn(dealer, mixed)
  const consecratedDrafts = draftsIn(dealer, consecrated)

  for (const slotId of ALL_BUT_WEAPON) {
    expect(epicDrafts[slotId]!.item, slotId).toBe('에픽 일반')
  }

  for (const slotId of ARMOR) {
    expect(mixedDrafts[slotId]!.item, slotId).toBe('에픽 잠식')
    expect(consecratedDrafts[slotId]!.item, slotId).toBe('에픽 축성')
  }

  for (const slotId of ACCESSORIES) {
    expect(consecratedDrafts[slotId]!.item, slotId).toBe('태초 흑아')
  }

  for (const slotId of SPECIALS) {
    expect(consecratedDrafts[slotId]!.item, slotId).toBe('에픽 일반')
  }

  expect(consecratedDrafts.WEAPON).toEqual(worn.WEAPON)
  expect(statusOf(dealer, consecrated, { kind: 'item', grade: '축성' })).toBe('applied')
  expect(statusOf(dealer, consecrated, { kind: 'item', grade: '흑아' })).toBe('applied')
  expect(statusOf(dealer, consecrated, { kind: 'item', grade: '에픽' })).toBe('available')
})

it('장비 세트를 고른 뒤에는 고른 세트의 장비로 바꾼다', () => {
  const rows = toSimulatorRows(dealer, loadedEnchantOptions)
  const equipmentSet = toEquipmentSet(dealer)
  const switched = simulatorReducer(NO_CHANGES, {
    type: 'equipmentSet',
    rows,
    equipmentSet,
    setItemId: SHADOW_SET
  })

  const changed = bulk(dealer, switched, { kind: 'item', grade: '흑아' })
  const shadowAmulet = equipmentVariantsOf(SHADOW_SET, 'AMULET').find(({ kind }) => kind === '흑아')

  expect(draftsIn(dealer, changed).AMULET!.variantId).toBe(shadowAmulet!.id)
})

it('풀조율은 조율할 수 있는 장비와 서약 결정을 모두 최대 단계로 올린다', () => {
  const epic = bulk(dealer, NO_CHANGES, { kind: 'item', grade: '에픽' })
  const tuned = bulk(dealer, epic, { kind: 'fullTune' })
  const drafts = draftsIn(dealer, tuned)

  for (const slotId of ALL_BUT_WEAPON) {
    expect(drafts[slotId]!.tune, slotId).toBe(3)
  }

  expect(crystalsIn(dealer, tuned)).toEqual([
    ...Array.from({ length: 8 }, () => 'epic 3'),
    ...Array.from({ length: 3 }, () => 'primordial 0')
  ])
  expect(statusOf(dealer, epic, { kind: 'fullTune' })).toBe('available')
  expect(statusOf(dealer, tuned, { kind: 'fullTune' })).toBe('applied')
})

it('강화와 증폭은 무기를 뺀 11부위를 고른 수치로 맞추고 장비와 마법부여는 그대로 둔다', () => {
  const amplified = bulk(dealer, NO_CHANGES, { kind: 'reinforce', reinforce: 13, amplified: true })
  const reinforced = bulk(dealer, amplified, { kind: 'reinforce', reinforce: 12, amplified: false })
  const worn = draftsIn(dealer, NO_CHANGES)

  for (const slotId of ALL_BUT_WEAPON) {
    expect(draftsIn(dealer, amplified)[slotId], slotId).toEqual({
      ...worn[slotId],
      reinforce: 13,
      amplified: true
    })
    expect(draftsIn(dealer, reinforced)[slotId], slotId).toEqual({
      ...worn[slotId],
      reinforce: 12,
      amplified: false
    })
  }

  expect(draftsIn(dealer, amplified).WEAPON).toEqual(worn.WEAPON)
})

it('115레벨이 아닌 장비와 비어 있는 부위는 강화, 증폭에서 빼고 나머지 부위만 바꾼다', () => {
  const equipment = dealer.equipment.equipment
    .filter(({ slotId }) => slotId !== 'RING')
    .map((item) => (item.slotId === 'JACKET' ? { ...item, itemAvailableLevel: 110 } : item))

  const detail = { ...dealer, equipment: { ...dealer.equipment, equipment } }
  const change: BulkChange = { kind: 'reinforce', reinforce: 13, amplified: true }
  const changed = bulk(detail, NO_CHANGES, change)

  expect(Object.keys(changed.equipment).toSorted()).toEqual(
    ALL_BUT_WEAPON.filter((slotId) => slotId !== 'JACKET' && slotId !== 'RING').toSorted()
  )
  expect(statusOf(detail, changed, change)).toBe('applied')
})

it('마법부여는 종결 선택지가 있는 부위만 종결로 바꾼다', () => {
  const changed = bulk(dealer, NO_CHANGES, { kind: 'bestEnchant' })
  const enchantIds = Object.entries(changed.equipment).map(([slotId, draft]) => [
    slotId,
    draft.enchantId
  ])

  expect(Object.fromEntries(enchantIds)).toEqual({
    JACKET: DEALER_JACKET_FINAL,
    PANTS: DEALER_PANTS_FINAL,
    AMULET: DEALER_AMULET_FINAL,
    EARRING: DEALER_EARRING_FINAL
  })
  expect(statusOf(dealer, changed, { kind: 'bestEnchant' })).toBe('applied')
})

it('종결과 옵션이 같은 마법부여를 낀 부위는 바꾸지 않는다', () => {
  const status = [
    { name: '모든 속성 강화', value: 35 },
    { name: '최종 데미지 증가', value: '2%' }
  ]

  const equipment = dealer.equipment.equipment.map((item) =>
    item.slotId === 'AMULET' ? { ...item, enchant: { ...item.enchant!, status } } : item
  )

  const detail = { ...dealer, equipment: { ...dealer.equipment, equipment } }
  const changed = bulk(detail, NO_CHANGES, { kind: 'bestEnchant' })

  expect(Object.keys(changed.equipment).toSorted()).toEqual(['EARRING', 'JACKET', 'PANTS'])
  expect(statusOf(detail, changed, { kind: 'bestEnchant' })).toBe('applied')
})

it('서약은 지금 세트의 태초 서약, 태초 결정 3개, 조율을 끝낸 에픽 결정 8개로 바꾸고 주소로 복원된다', () => {
  const changed = bulk(buffer, NO_CHANGES, { kind: 'bestOath' })
  const crystals = crystalsIn(buffer, changed)
  const wornRows = toSimulatorRows(buffer, loadedEnchantOptions)
  const equipmentSet = toEquipmentSet(buffer)
  const wornOath = toSimulatorOath(buffer)
  const restored = restoreChanges(
    {
      wornRows,
      equipmentSet,
      wornOath,
      avatarPresetAvailable: false,
      switching: null
    },
    encodeChanges(changed)
  )

  expect(changed.oath.body).toBe(oathVariantOf(DRAGON_OATH_SET, '태초')!.id)
  expect(crystals.filter((crystal) => crystal === 'primordial 0')).toHaveLength(3)
  expect(crystals.filter((crystal) => crystal === 'epic 3')).toHaveLength(8)
  expect(statusOf(buffer, changed, { kind: 'bestOath' })).toBe('applied')
  expect(restored).toEqual(changed)
})

it('이미 낀 태초 결정은 그 칸에 남기고 조율이 덜 된 에픽 결정만 바꾼다', () => {
  const changed = bulk(dealer, NO_CHANGES, { kind: 'bestOath' })

  expect(changed.oath.body).toBeNull()
  expect(Object.keys(changed.oath.crystals)).toEqual(['6', '7'])
  expect(crystalsIn(dealer, changed)).toEqual([
    ...Array.from({ length: 8 }, () => 'epic 3'),
    ...Array.from({ length: 3 }, () => 'primordial 0')
  ])
})

it('서약 세트를 모르면 서약 일괄 변경을 쓸 수 없고, 세트를 고르면 비어 있던 서약과 결정을 채운다', () => {
  const detail = { ...dealer, oath: null }
  const oath = toSimulatorOath(detail)
  const picked = simulatorReducer(NO_CHANGES, { type: 'oathSet', oath, setId: DRAGON_OATH_SET })
  const changed = bulk(detail, picked, { kind: 'bestOath' })

  expect(statusOf(detail, NO_CHANGES, { kind: 'bestOath' })).toBe('unavailable')
  expect(changed.oath.body).toBe(oathVariantOf(DRAGON_OATH_SET, '태초')!.id)
  expect(crystalsIn(detail, changed)).toEqual([
    ...Array.from({ length: 3 }, () => 'primordial 0'),
    ...Array.from({ length: 8 }, () => 'epic 3')
  ])
})

it('착용한 태초 결정을 내린 뒤 서약을 일괄 변경해도 주소로 같은 결정이 복원된다', () => {
  const oath = toSimulatorOath(dealer)
  const epicId = oath.crystals[0]!.wornVariantId
  const lowered = simulatorReducer(NO_CHANGES, {
    type: 'crystal',
    oath,
    crystal: oath.crystals[10]!,
    draft: { variantId: epicId, tune: 3 }
  })

  const changed = bulk(dealer, lowered, { kind: 'bestOath' })
  const wornRows = toSimulatorRows(dealer, loadedEnchantOptions)
  const equipmentSet = toEquipmentSet(dealer)
  const context = {
    wornRows,
    equipmentSet,
    wornOath: oath,
    avatarPresetAvailable: false,
    switching: null
  }

  expect(crystalsIn(dealer, changed)[0]).toBe('primordial 0')
  expect(restoreChanges(context, encodeChanges(changed))).toEqual(changed)
})

it('에픽이 없는 세트의 장비를 낀 부위가 남으면 에픽을 모두 적용한 것으로 보지 않는다', () => {
  const dimensionShoes = equipmentVariantsOf(DIMENSION_SET, 'SHOES').at(-1)!
  const equipment = dealer.equipment.equipment.map((item) =>
    item.slotId === 'SHOES'
      ? { ...item, ...dimensionShoes.item, setItemId: DIMENSION_SET, setItemName: null }
      : item
  )

  const detail = { ...dealer, equipment: { ...dealer.equipment, equipment } }
  const changed = bulk(detail, NO_CHANGES, { kind: 'item', grade: '에픽' })

  expect(draftsIn(detail, changed).SHOES!.variantId).toBe(dimensionShoes.id)
  expect(draftsIn(detail, changed).JACKET!.item).toBe('에픽 일반')
  expect(statusOf(detail, changed, { kind: 'item', grade: '에픽' })).toBe('available')
})

it('마법부여 목록을 받기 전에 장비 세트를 바꾸고 강화를 일괄 변경해도 고른 마법부여를 지우지 않는다', () => {
  const enchanted = bulk(dealer, NO_CHANGES, { kind: 'bestEnchant' })
  const rows = toSimulatorRows(dealer, { status: 'loading', options: null })
  const oath = toSimulatorOath(dealer)
  const equipmentSet = toEquipmentSet(dealer)
  const switched = simulatorReducer(enchanted, {
    type: 'equipmentSet',
    rows,
    equipmentSet,
    setItemId: SHADOW_SET
  })

  const shadowRows = rowsInEquipmentSet(rows, SHADOW_SET)
  const changed = changeInBulk(
    switched,
    { kind: 'reinforce', reinforce: 13, amplified: true },
    { rows: shadowRows, oath }
  )

  expect(changed.equipment.PANTS).toMatchObject({
    enchantId: DEALER_PANTS_FINAL,
    reinforce: 13,
    amplified: true
  })
})

it('선택한 장비만 등급 적용 여부를 판단하고 서약 일괄 변경은 막는다', () => {
  const { rows, oath } = targetOf(dealer)
  const selected = rows.filter((row) => row.kind === 'equipment' && row.slot.slotId === 'JACKET')
  const target = { rows: selected, oath, selectedOnly: true }
  const grade = { kind: 'item', grade: '잠식' } as const
  const changed = changeInBulk(NO_CHANGES, grade, target)
  expect(Object.keys(changed.equipment)).toEqual(['JACKET'])
  expect(bulkStatusOf(grade, target, changed)).toBe('applied')
  expect(bulkStatusOf(grade, { rows, oath }, changed)).toBe('available')
  expect(bulkStatusOf({ kind: 'bestOath' }, target, changed)).toBe('unavailable')
  expect(changeInBulk(changed, { kind: 'bestOath' }, target)).toEqual(changed)
})
