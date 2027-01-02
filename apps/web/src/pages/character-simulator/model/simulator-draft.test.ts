// @vitest-environment jsdom
import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import {
  EQUIPMENT_VARIANT_SLOTS,
  type EquipmentVariantSlot,
  equipmentVariantsOf
} from '@dfragon/lib/equipment-variants'
import { expect, it } from 'vitest'
import {
  AURA_FINAL,
  AURA_SEMI,
  BUFFER_JACKET_FINAL,
  CREATURE_FINAL,
  CREATURE_SEMI,
  DEALER_AMULET_FINAL,
  DEALER_EARRING_FINAL,
  DEALER_PANTS_FINAL,
  DEALER_PANTS_WORN,
  enchantOptionsFixture,
  loadedEnchantOptions,
  TITLE_BARRACKS,
  TITLE_FINAL,
  TITLE_FINAL_PLATINUM,
  TITLE_SEMI
} from '#pages/character-simulator/api/enchant-options.fixture'
import { enchantOptionsSchema } from '#entities/item'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import {
  draftOf,
  hasChanges,
  NO_CHANGES,
  EMPTY_SLOT_NAME,
  resolvedItemsOf,
  rowsInEquipmentSet,
  closestWeaponOf,
  type SimulatorAction,
  type SimulatorChanges,
  type SimulatorRow,
  type SimulatorSlot,
  type SimulatorSlotItem,
  type SimulationChange,
  simulationBody,
  simulatorReducer,
  slotItemChoiceOf,
  selectableEquipmentSetsOf,
  toEquipmentSet,
  toSimulatorRows,
  TUNED_WEAPON_NAME,
  tuneLimitOf
} from './simulator-draft'
import { withoutWeapon } from '#pages/character-simulator/api/simulation.fixture'
import { toSimulatorSwitching } from './simulator-switching'

const GRADE_SLOTS = [
  'WEAPON',
  'JACKET',
  'SHOULDER',
  'PANTS',
  'SHOES',
  'WAIST',
  'AMULET',
  'WRIST',
  'RING',
  'SUPPORT',
  'MAGIC_STON',
  'EARRING'
]

// 딜러 fixture는 소울 페어리 세트의 5축성 공용 이름 아이템을, 버퍼 fixture는 에테리얼 오브 아츠 세트와 세트 밖 고유 팔찌를 낀다.
const SOUL_FAIRY_SET = '4ee7bd5912cda6e2a24c1f36d5202b46'
const SHADOW_SET = '3af7c961e7d8cd8b5b42c5f82af2a0ad'
const ETHEREAL_SET = '93e7825053bdec4e0f4c12837cf4f57e'
const DIMENSION_SET = 'b9403caf99c157682d1d468d899e9aaa'
const EXALTED_RING_ID = 'aa5273499f19ddba846919dbb6857d82'
const UNCHANGED_ITEM = { enchantId: null, variantId: null, tune: 0, potency: null, release: null }
const KEPT_ITEM = { variantId: null, tune: null, potency: null, release: null }
// 딜러 fixture는 낫 해방 계열의 해방 수치 100 무기(재앙의 송곳니)를 낀다.
const SCYTHE_RELEASE = '89c42c1d02e6749244ce518e9b34e1c7'
const WORN_WEAPON = { variantId: SCYTHE_RELEASE, release: 100 }

function variantOf(setItemId: string, slotId: EquipmentVariantSlot, rarity: string, kind: string) {
  const found = equipmentVariantsOf(setItemId, slotId).find(
    (variant) => variant.rarity === rarity && variant.kind === kind
  )
  expect(found, `${slotId} ${rarity} ${kind}`).toBeDefined()

  return found!
}

function withItem(
  detail: CharacterDetailView,
  slotId: string,
  item: Partial<CharacterDetailView['equipment']['equipment'][number]>
): CharacterDetailView {
  const equipment = detail.equipment.equipment.map((current) =>
    current.slotId === slotId ? { ...current, ...item } : current
  )

  return { ...detail, equipment: { ...detail.equipment, equipment } }
}

function slotsOf(rows: readonly SimulatorRow[]): SimulatorSlot[] {
  return rows.flatMap((row) => {
    if (row.kind !== 'equipment') {
      return []
    }

    return [row.slot]
  })
}

function slotItemsIn(rows: readonly SimulatorRow[]): SimulatorSlotItem[] {
  return rows.flatMap((row) => {
    if (row.kind !== 'slotItem') {
      return []
    }

    return [row.slotItem]
  })
}

function slotOf(slots: readonly SimulatorSlot[], slotId: EnchantGradeSlot): SimulatorSlot {
  const slot = slots.find((candidate) => candidate.slotId === slotId)
  expect(slot, slotId).toBeDefined()

  return slot!
}

function apply(changes: SimulatorChanges, ...actions: SimulatorAction[]): SimulatorChanges {
  return actions.reduce(simulatorReducer, changes)
}

const dealerRows = toSimulatorRows(characterDetailFixture('dealer'), loadedEnchantOptions)
const dealerSlots = slotsOf(dealerRows)
const weapon = slotOf(dealerSlots, 'WEAPON')
const amulet = slotOf(dealerSlots, 'AMULET')

it('장비 12부위를 응답 순서대로 두고, 착용한 수치와 강화, 증폭을 기본값으로 둔다', () => {
  expect(dealerSlots.map(({ slotId }) => slotId)).toEqual(GRADE_SLOTS)
  expect(draftOf(weapon, NO_CHANGES)).toEqual({
    ...UNCHANGED_ITEM,
    ...WORN_WEAPON,
    reinforce: 10,
    amplified: false
  })
  expect(draftOf(slotOf(dealerSlots, 'EARRING'), NO_CHANGES)).toEqual({
    ...UNCHANGED_ITEM,
    reinforce: 8,
    amplified: true,
    variantId: variantOf(SOUL_FAIRY_SET, 'EARRING', '에픽', '일반').id
  })
  expect(simulationBody(dealerRows, null, NO_CHANGES)).toEqual({ equipment: [] })
})

it('버퍼의 0 증폭 장비는 증폭으로 두고, 마법부여 목록은 버퍼 선택지에서만 고른다', () => {
  const bufferSlots = slotsOf(
    toSimulatorRows(characterDetailFixture('buffer'), loadedEnchantOptions)
  )
  const jacket = slotOf(bufferSlots, 'JACKET')

  expect(draftOf(jacket, NO_CHANGES)).toEqual({
    ...UNCHANGED_ITEM,
    reinforce: 0,
    amplified: true,
    variantId: variantOf(ETHEREAL_SET, 'JACKET', '레전더리', '일반').id
  })
  expect(jacket.enchantChoices.map(({ id }) => id)).toEqual([BUFFER_JACKET_FINAL])
})

it('바꾼 부위만 그 부위의 원하는 상태 전체로 요청 body에 넣고, 원래 값으로 되돌리면 뺀다', () => {
  const enchantId = DEALER_AMULET_FINAL
  const changed = apply(
    NO_CHANGES,
    { type: 'change', slot: amulet, draft: { enchantId } },
    { type: 'change', slot: weapon, draft: { reinforce: 12 } },
    { type: 'change', slot: weapon, draft: { amplified: true } }
  )

  expect(simulationBody(dealerRows, null, changed)).toEqual({
    equipment: [
      { ...KEPT_ITEM, slotId: 'WEAPON', reinforce: 12, amplified: true, enchantId: null },
      { ...KEPT_ITEM, slotId: 'AMULET', reinforce: 0, amplified: false, enchantId }
    ]
  })

  const restored = apply(
    changed,
    { type: 'change', slot: weapon, draft: { reinforce: 10, amplified: false } },
    { type: 'change', slot: amulet, draft: { enchantId: null } }
  )

  expect(restored).toEqual(NO_CHANGES)
})

it('초기화하면 바꾼 부위가 모두 원래대로 돌아간다', () => {
  const changed = apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { reinforce: 15 } })

  expect(apply(changed, { type: 'reset' })).toEqual(NO_CHANGES)
})

it('수치는 +0부터 +20까지 받고, 20을 넘는 장비는 지금 수치까지 받는다', () => {
  const overLimit = slotOf(
    slotsOf(
      toSimulatorRows(
        withItem(characterDetailFixture('dealer'), 'WEAPON', { reinforce: 23 }),
        loadedEnchantOptions
      )
    ),
    'WEAPON'
  )

  expect(weapon.reinforceLimit).toBe(20)
  expect(overLimit.reinforceLimit).toBe(23)
  expect(
    draftOf(weapon, apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { reinforce: 20 } }))
  ).toEqual({ ...UNCHANGED_ITEM, ...WORN_WEAPON, reinforce: 20, amplified: false })
  expect(
    draftOf(weapon, apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { reinforce: 0 } }))
  ).toEqual({ ...UNCHANGED_ITEM, ...WORN_WEAPON, reinforce: 0, amplified: false })
  expect(apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { reinforce: 21 } })).toEqual(
    NO_CHANGES
  )
  expect(apply(NO_CHANGES, { type: 'change', slot: overLimit, draft: { reinforce: 24 } })).toEqual(
    NO_CHANGES
  )
  expect(apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { reinforce: -1 } })).toEqual(
    NO_CHANGES
  )
  expect(
    draftOf(
      overLimit,
      apply(NO_CHANGES, { type: 'change', slot: overLimit, draft: { reinforce: 22 } })
    )
  ).toEqual({ ...UNCHANGED_ITEM, ...WORN_WEAPON, reinforce: 22, amplified: false })
})

it('마법부여 선택지는 응답의 종결, 준종결, 배럭 순서이고 첫 카드와 그 뒤 첫 재화 카드를 둔다', () => {
  const pants = slotOf(dealerSlots, 'PANTS')

  expect(pants.enchantChoicesStatus).toBe('success')
  expect(
    pants.enchantChoices.map(({ tier, cards }) => [tier, ...cards.map(({ itemName }) => itemName)])
  ).toEqual([
    ['종결', '합성 하의 카드'],
    ['준종결', '합성 준종결 하의 카드'],
    ['배럭', '합성 배럭 하의 카드', '합성 하의 보주'],
    ['배럭', '합성 교환 하의 보주']
  ])
})

it('착용한 마법부여와 표시가 같은 선택지가 있으면 그 선택지의 첫 카드를 착용 카드로 두고, 없으면 null이다', () => {
  expect(slotOf(dealerSlots, 'PANTS').wornEnchantCard?.itemName).toBe('합성 준종결 하의 카드')
  expect(amulet.wornEnchantCard).toBeNull()
})

it('선택지를 받는 중이거나 받지 못하면 선택지 없이 그 상태를 두고, 착용 카드도 없다', () => {
  for (const status of ['loading', 'error'] as const) {
    const pants = slotOf(
      slotsOf(toSimulatorRows(characterDetailFixture('dealer'), { status, options: null })),
      'PANTS'
    )

    expect(pants.enchantChoicesStatus).toBe(status)
    expect(pants.enchantChoices).toEqual([])
    expect(pants.wornEnchantCard).toBeNull()
  }
})

it('그 부위 선택지에 없는 마법부여는 받지 않는다', () => {
  expect(
    apply(NO_CHANGES, { type: 'change', slot: amulet, draft: { enchantId: DEALER_PANTS_FINAL } })
  ).toEqual(NO_CHANGES)
})

it('고른 마법부여가 다시 받은 선택지에 없으면 착용한 마법부여로 되돌려 요청한다', () => {
  const pants = slotOf(dealerSlots, 'PANTS')
  const changed = apply(NO_CHANGES, {
    type: 'change',
    slot: pants,
    draft: { enchantId: DEALER_PANTS_WORN }
  })
  const slots = enchantOptionsFixture.slots.filter(({ slotId }) => slotId !== 'PANTS')
  const options = enchantOptionsSchema.parse({ slots, slotItems: enchantOptionsFixture.slotItems })
  const refetched = toSimulatorRows(characterDetailFixture('dealer'), {
    status: 'success',
    options
  })

  expect(draftOf(slotOf(slotsOf(refetched), 'PANTS'), changed).enchantId).toBeNull()
  expect(simulationBody(refetched, null, changed).equipment).toEqual([
    expect.objectContaining({ slotId: 'PANTS', enchantId: null })
  ])
})

it('115레벨이 아닌 장비는 수치와 강화, 증폭을 바꾸지 않고 마법부여만 바꾼다', () => {
  const detail = withItem(characterDetailFixture('dealer'), 'AMULET', { itemAvailableLevel: 110 })
  const oldAmulet = slotOf(slotsOf(toSimulatorRows(detail, loadedEnchantOptions)), 'AMULET')
  const enchantId = DEALER_AMULET_FINAL
  const changed = apply(
    NO_CHANGES,
    { type: 'change', slot: oldAmulet, draft: { reinforce: 12 } },
    { type: 'change', slot: oldAmulet, draft: { amplified: true } },
    { type: 'change', slot: oldAmulet, draft: { enchantId } }
  )

  expect(oldAmulet.reinforceEditable).toBe(false)
  expect(weapon.reinforceEditable).toBe(true)
  expect(simulationBody([{ kind: 'equipment', slot: oldAmulet }], null, changed)).toEqual({
    equipment: [{ ...KEPT_ITEM, slotId: 'AMULET', reinforce: 0, amplified: false, enchantId }]
  })
})

const [title, creature, aura] = slotItemsIn(dealerRows)

it('칭호는 응답의 부위 자리에, 크리쳐와 오라는 장비 뒤에 두고 착용한 아이템과 선택 목록을 준다', () => {
  const order = dealerRows.map((row) => {
    if (row.kind === 'equipment') {
      return row.slot.slotId
    }

    return row.slotItem.category
  })

  expect(order).toEqual(['WEAPON', 'title', ...GRADE_SLOTS.slice(1), 'creature', 'aura'])
  expect(
    [title, creature, aura].map((slotItem) => [slotItem!.slotName, slotItem!.itemName])
  ).toEqual([
    ['칭호', '프로스트의 전설 플래티넘'],
    ['크리쳐', '운명을 담는 재단사'],
    ['오라', '고결한 영혼의 잔상']
  ])
  expect([title, creature, aura].map((slotItem) => slotItem!.wornChoiceId)).toEqual([
    TITLE_FINAL_PLATINUM,
    CREATURE_FINAL,
    AURA_SEMI
  ])
  expect(title!.choices.map(({ id, tier, name, itemId }) => [id, tier, name, itemId])).toEqual([
    [TITLE_FINAL_PLATINUM, '종결', '프로스트의 전설 플래티넘', '53ebb215d0249e099ed0cd456e7ff2e4'],
    [TITLE_FINAL, '종결', '군자의 사계', 'efef96c0ebc3ace0a7aed5bb82b4ff67'],
    [TITLE_SEMI, '준종결', '진정한 각성을 이룬 자', 'c89a01593a155a3cbaaf272084d8fb57'],
    [TITLE_BARRACKS, '배럭', '세리아의 풍성한 선물 Ver.2', '29f088750881775babb636fdfda1d705']
  ])
  expect(slotItemChoiceOf(title!, NO_CHANGES)).toBeNull()
})

it('같은 효과의 칭호에 매물이 없으면 가장 최근에 거래된 카드의 가격을 표시한다', () => {
  const options = structuredClone(enchantOptionsFixture)
  const cards = options.slotItems[0]!.tiers[0]!.options.find(({ id }) => id === TITLE_FINAL)!.cards
  Object.assign(cards[0]!, {
    unitPrice: null,
    lastSale: { soldAt: '2026-12-30T11:00:01', unitPrice: 100 }
  })
  Object.assign(cards[1]!, {
    unitPrice: null,
    lastSale: { soldAt: '2026-12-30T11:00:02', unitPrice: 500 }
  })
  const [title] = slotItemsIn(
    toSimulatorRows(characterDetailFixture('dealer'), {
      status: 'success',
      options: enchantOptionsSchema.parse(options)
    })
  )
  const choice = title!.choices.find(({ id }) => id === TITLE_FINAL)
  expect(choice?.name).toBe('군자의 사계')
  expect(choice?.cards).toMatchObject([
    { itemName: '프로스트의 전설', unitPrice: null, lastSale: { unitPrice: 500 } }
  ])
})

it('칭호, 크리쳐, 오라는 고른 것만 장비 변경과 함께 body에 넣고, 장비를 바꾸지 않았으면 빈 equipment로 보낸다', () => {
  const chosen = apply(
    NO_CHANGES,
    { type: 'slotItem', slotItem: title!, id: TITLE_FINAL },
    { type: 'slotItem', slotItem: aura!, id: AURA_FINAL }
  )

  expect(slotItemChoiceOf(title!, chosen)).toBe(TITLE_FINAL)
  expect(simulationBody(dealerRows, null, chosen)).toEqual({
    equipment: [],
    title: TITLE_FINAL,
    aura: AURA_FINAL
  })

  const withWeapon = apply(chosen, { type: 'change', slot: weapon, draft: { reinforce: 11 } })

  expect(simulationBody(dealerRows, null, withWeapon)).toEqual({
    equipment: [
      { ...KEPT_ITEM, slotId: 'WEAPON', reinforce: 11, amplified: false, enchantId: null }
    ],
    title: TITLE_FINAL,
    aura: AURA_FINAL
  })
})

it('현재 아이템으로 되돌리거나 초기화하면 고른 칭호, 크리쳐, 오라를 지운다', () => {
  const chosen = apply(NO_CHANGES, { type: 'slotItem', slotItem: creature!, id: CREATURE_SEMI })

  expect(hasChanges(chosen)).toBe(true)
  expect(apply(chosen, { type: 'slotItem', slotItem: creature!, id: null })).toEqual(NO_CHANGES)
  expect(apply(chosen, { type: 'reset' })).toEqual(NO_CHANGES)
})

it('착용 아이템이 속한 선택지를 고르면 바꾸지 않은 상태로 둔다', () => {
  const chosen = apply(NO_CHANGES, { type: 'slotItem', slotItem: title!, id: TITLE_FINAL })

  expect(apply(chosen, { type: 'slotItem', slotItem: title!, id: title!.wornChoiceId })).toEqual(
    NO_CHANGES
  )
  expect(
    apply(NO_CHANGES, { type: 'slotItem', slotItem: title!, id: title!.wornChoiceId })
  ).toEqual(NO_CHANGES)
})

it('선택지에 없는 착용 아이템은 속한 선택지가 없다', () => {
  // 849 명성의 플래티넘 칭호는 실험실 선택지에 없다. itemId는 합성 값이다.
  const detail = withItem(characterDetailFixture('dealer'), 'TITLE', {
    itemId: 'f'.repeat(32),
    itemName: '진정한 각성을 이룬 자 플래티넘[35Lv]'
  })
  const [unlisted] = slotItemsIn(toSimulatorRows(detail, loadedEnchantOptions))

  expect(unlisted!.wornChoiceId).toBeNull()
  expect(unlisted!.itemName).toBe('진정한 각성을 이룬 자 플래티넘')
})

it('그 부위의 목록에 없는 id는 받지 않는다', () => {
  expect(apply(NO_CHANGES, { type: 'slotItem', slotItem: title!, id: CREATURE_SEMI })).toEqual(
    NO_CHANGES
  )
})

it('받은 선택지에 없는 칭호 id는 고르지 않은 것으로 보고 요청에 넣지 않는다', () => {
  const changes = { ...NO_CHANGES, slotItems: { title: 'lab:title:removed', aura: AURA_FINAL } }

  expect(slotItemChoiceOf(title!, changes)).toBeNull()
  expect(simulationBody(dealerRows, null, changes)).toEqual({ equipment: [], aura: AURA_FINAL })
})

it('착용 크리쳐는 실험실 알 이름 대신 선택지의 게임 아이템 이름으로, 착용 오라는 Neople id로 선택지를 찾는다', () => {
  const detail = characterDetailFixture('dealer')
  // 크리쳐는 id를, 오라는 이름을 선택지 카드와 다르게 둔 합성 값이다.
  const otherForms = {
    ...detail,
    creature: { ...detail.creature!, itemId: 'c'.repeat(32), itemName: '운명을 담는 재단사' },
    avatar: detail.avatar.map((item) =>
      item.slotId === 'AURORA' ? { ...item, itemName: '고결한 영혼의 잔상[기간제]' } : item
    )
  }
  const [, wornCreature, wornAura] = slotItemsIn(toSimulatorRows(otherForms, loadedEnchantOptions))

  expect(wornCreature!.choices.find(({ id }) => id === CREATURE_FINAL)!.cards[0]!.itemName).toBe(
    '운명을 담는 재단사 알'
  )
  expect(wornCreature!.wornChoiceId).toBe(CREATURE_FINAL)
  expect(wornAura!.wornChoiceId).toBe(AURA_SEMI)
})

it('실험실 목록을 받기 전과 받지 못했을 때는 칭호, 크리쳐, 오라 선택지가 없고 받은 상태를 준다', () => {
  for (const status of ['loading', 'error'] as const) {
    const rows = toSimulatorRows(characterDetailFixture('dealer'), { status, options: null })

    expect(
      slotItemsIn(rows).map(({ choices, choicesStatus, wornChoiceId }) => [
        choices.length,
        choicesStatus,
        wornChoiceId
      ]),
      status
    ).toEqual([
      [0, status, null],
      [0, status, null],
      [0, status, null]
    ])
  }
})

it('칭호, 크리쳐, 오라를 착용하지 않은 캐릭터도 그 줄을 비어 있음으로 두고 묶음을 고를 수 있다', () => {
  const detail = characterDetailFixture('dealer')
  const bare = {
    ...detail,
    equipment: {
      ...detail.equipment,
      equipment: detail.equipment.equipment.filter(({ slotId }) => slotId !== 'TITLE')
    },
    creature: null,
    avatar: detail.avatar.filter(({ slotId }) => slotId !== 'AURORA')
  }
  const rows = toSimulatorRows(bare, loadedEnchantOptions)
  const slotItems = slotItemsIn(rows)
  const [title] = slotItems
  const id = title!.choices[0]!.id
  const chosen = apply(NO_CHANGES, { type: 'slotItem', slotItem: title!, id })

  expect(slotItems.map(({ category, slotName }) => [category, slotName])).toEqual([
    ['title', '칭호'],
    ['creature', '크리쳐'],
    ['aura', '오라']
  ])
  expect(
    slotItems.every(
      ({ itemId, itemName, wornChoiceId }) =>
        itemId === null && itemName === EMPTY_SLOT_NAME && wornChoiceId === null
    )
  ).toBe(true)
  expect(slotsOf(rows)).toHaveLength(12)
  expect(simulationBody(rows, null, chosen)).toEqual({ equipment: [], title: id })
})

const bufferDetail = characterDetailFixture('buffer')
const bufferRows = toSimulatorRows(bufferDetail, loadedEnchantOptions)
const bufferSlots = slotsOf(bufferRows)
const dealerJacket = slotOf(dealerSlots, 'JACKET')
const dealerSupport = slotOf(dealerSlots, 'SUPPORT')
const dealerEarring = slotOf(dealerSlots, 'EARRING')

function idsOf(variants: readonly { id: string }[]): string[] {
  return variants.map(({ id }) => id)
}

it('무기를 뺀 11부위는 낀 아이템 세트의 선택지를 두고, 낀 공용 이름 아이템은 그 선택지로 고른 상태다', () => {
  expect(idsOf(dealerJacket.variants)).toEqual(idsOf(equipmentVariantsOf(SOUL_FAIRY_SET, 'JACKET')))
  expect(dealerJacket.wornVariantId).toBe(variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '축성').id)
  expect(amulet.wornVariantId).toBe(variantOf(SOUL_FAIRY_SET, 'AMULET', '태초', '일반').id)
  expect(idsOf(slotOf(dealerSlots, 'RING').variants)).toContain(EXALTED_RING_ID)
})

it('세트 밖 장비를 낀 부위는 주 세트의 선택지를 두고 착용 아이템은 선택지에 없는 착용 중 상태다', () => {
  const wrist = slotOf(bufferSlots, 'WRIST')

  expect(wrist.itemName).toBe('고유 - 모독자의 조소 팔찌')
  expect(idsOf(wrist.variants)).toEqual(idsOf(equipmentVariantsOf(ETHEREAL_SET, 'WRIST')))
  expect(wrist.wornVariantId).toBeNull()
  expect(draftOf(wrist, NO_CHANGES).variantId).toBeNull()
})

const [bufferSet] = bufferDetail.equipment.setItemInfo

function pointed(setItemId: string | null, current: number) {
  return {
    ...bufferSet!,
    setItemId,
    active: { setPoint: { current, min: null, max: null }, status: [] }
  }
}

function withSets(
  detail: CharacterDetailView,
  setItemInfo: CharacterDetailView['equipment']['setItemInfo']
): CharacterDetailView {
  return { ...detail, equipment: { ...detail.equipment, setItemInfo } }
}

it('주 세트는 세트 포인트와 setItemId가 모두 있는 세트 가운데 세트 포인트가 가장 큰 세트다', () => {
  const detail = withSets(bufferDetail, [
    pointed(null, 9_999),
    { ...bufferSet!, setItemId: SOUL_FAIRY_SET, active: null },
    pointed(ETHEREAL_SET, 100)
  ])
  const wrist = slotOf(slotsOf(toSimulatorRows(detail, loadedEnchantOptions)), 'WRIST')

  expect(idsOf(wrist.variants)).toEqual(idsOf(equipmentVariantsOf(ETHEREAL_SET, 'WRIST')))
})

it('선택 목록에 없는 세트의 장비를 낀 부위는 세트 밖 장비처럼 선택 목록에 있는 주 세트의 선택지를 둔다', () => {
  const unlistedSet = 'unlisted-set'
  const detail = withSets(withItem(bufferDetail, 'WRIST', { setItemId: unlistedSet }), [
    pointed(unlistedSet, 9_999),
    pointed(ETHEREAL_SET, 100)
  ])
  const wrist = slotOf(slotsOf(toSimulatorRows(detail, loadedEnchantOptions)), 'WRIST')

  expect(equipmentVariantsOf(unlistedSet, 'WRIST')).toEqual([])
  expect(idsOf(wrist.variants)).toEqual(idsOf(equipmentVariantsOf(ETHEREAL_SET, 'WRIST')))
  expect(wrist.wornVariantId).toBeNull()
})

it('세트 밖 유일 장비를 낀 부위는 주 세트의 선택지에서 유일 장비가 고른 상태이고 착용한 정밀도를 초기값으로 둔다', () => {
  const detail = withItem(characterDetailFixture('dealer'), 'RING', {
    itemId: EXALTED_RING_ID,
    itemName: '광휘를 머금은 눈동자',
    setItemId: null,
    potency: { value: '35%' }
  })
  const ring = slotOf(slotsOf(toSimulatorRows(detail, loadedEnchantOptions)), 'RING')
  const epic = variantOf(SOUL_FAIRY_SET, 'RING', '에픽', '일반')
  const changed = apply(NO_CHANGES, { type: 'change', slot: ring, draft: { potency: 60 } })

  expect(idsOf(ring.variants)).toEqual(idsOf(equipmentVariantsOf(SOUL_FAIRY_SET, 'RING')))
  expect(draftOf(ring, NO_CHANGES)).toMatchObject({ variantId: EXALTED_RING_ID, potency: 35 })
  expect(simulationBody([{ kind: 'equipment', slot: ring }], null, changed).equipment).toEqual([
    { slotId: 'RING', reinforce: 0, amplified: false, enchantId: null, ...KEPT_ITEM, potency: 60 }
  ])

  const back = apply(
    changed,
    { type: 'change', slot: ring, draft: { variantId: epic.id } },
    { type: 'change', slot: ring, draft: { variantId: EXALTED_RING_ID } }
  )

  expect(draftOf(ring, back).potency).toBe(35)
  expect(back).toEqual(NO_CHANGES)
})

it('아이템을 바꿔도 수치, 증폭, 마법부여는 그대로 두고 조율은 바꾼 아이템이 조율할 수 있는 단계까지만 둔다', () => {
  const enchantId = DEALER_EARRING_FINAL
  const exalted = variantOf(SOUL_FAIRY_SET, 'EARRING', '태초', '유일')
  const legendary = variantOf(SOUL_FAIRY_SET, 'EARRING', '레전더리', '일반')
  const tuned = apply(
    NO_CHANGES,
    { type: 'change', slot: dealerEarring, draft: { enchantId } },
    { type: 'change', slot: dealerEarring, draft: { tune: 3 } },
    { type: 'change', slot: dealerEarring, draft: { variantId: legendary.id } }
  )

  expect(draftOf(dealerEarring, tuned)).toEqual({
    reinforce: 8,
    amplified: true,
    enchantId,
    variantId: legendary.id,
    tune: 3,
    potency: null,
    release: null
  })
  expect(
    draftOf(
      dealerEarring,
      apply(tuned, { type: 'change', slot: dealerEarring, draft: { variantId: exalted.id } })
    )
  ).toEqual({
    reinforce: 8,
    amplified: true,
    enchantId,
    variantId: exalted.id,
    tune: 0,
    potency: 100,
    release: null
  })
})

it('조율은 0단계부터 그 아이템의 단계까지만 받고, 조율할 수 없는 아이템과 무기는 받지 않는다', () => {
  expect(
    draftOf(
      dealerSupport,
      apply(NO_CHANGES, { type: 'change', slot: dealerSupport, draft: { tune: 3 } })
    ).tune
  ).toBe(3)
  expect(apply(NO_CHANGES, { type: 'change', slot: dealerSupport, draft: { tune: 4 } })).toEqual(
    NO_CHANGES
  )
  expect(apply(NO_CHANGES, { type: 'change', slot: amulet, draft: { tune: 1 } })).toEqual(
    NO_CHANGES
  )
  expect(apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { tune: 1 } })).toEqual(
    NO_CHANGES
  )
})

it('정밀도는 유일 장비에서만 0부터 100까지 정수로 받는다', () => {
  const exalted = variantOf(SOUL_FAIRY_SET, 'EARRING', '태초', '유일')
  const chosen = apply(NO_CHANGES, {
    type: 'change',
    slot: dealerEarring,
    draft: { variantId: exalted.id }
  })

  expect(draftOf(dealerEarring, chosen).potency).toBe(100)
  expect(
    draftOf(
      dealerEarring,
      apply(chosen, { type: 'change', slot: dealerEarring, draft: { potency: 0 } })
    ).potency
  ).toBe(0)
  for (const potency of [101, -1, 50.5]) {
    expect(apply(chosen, { type: 'change', slot: dealerEarring, draft: { potency } })).toEqual(
      chosen
    )
  }
  expect(
    apply(NO_CHANGES, { type: 'change', slot: dealerSupport, draft: { potency: 50 } })
  ).toEqual(NO_CHANGES)
})

it('아이템, 조율, 정밀도를 바꾼 부위는 바꾼 값만 요청 body에 싣고 착용 아이템을 유지한 칸은 null로 둔다', () => {
  const corroded = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '잠식')
  const exalted = variantOf(SOUL_FAIRY_SET, 'EARRING', '태초', '유일')
  const changed = apply(
    NO_CHANGES,
    { type: 'change', slot: dealerJacket, draft: { variantId: corroded.id } },
    { type: 'change', slot: dealerSupport, draft: { tune: 2 } },
    { type: 'change', slot: dealerEarring, draft: { variantId: exalted.id } },
    { type: 'change', slot: dealerEarring, draft: { potency: 70 } }
  )
  const base = { reinforce: 0, amplified: false, enchantId: null }

  expect(simulationBody(dealerRows, null, changed)).toEqual({
    equipment: [
      { slotId: 'JACKET', ...base, variantId: corroded.id, tune: 0, potency: null, release: null },
      { slotId: 'SUPPORT', ...base, variantId: null, tune: 2, potency: null, release: null },
      {
        slotId: 'EARRING',
        reinforce: 8,
        amplified: true,
        enchantId: null,
        variantId: exalted.id,
        tune: 0,
        potency: 70,
        release: null
      }
    ]
  })
})

it('착용 아이템의 선택지나 착용 중 항목으로 되돌리면 그 부위를 요청에서 뺀다', () => {
  const wrist = slotOf(bufferSlots, 'WRIST')
  const primeval = variantOf(ETHEREAL_SET, 'WRIST', '태초', '일반')
  const consecrated = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '축성')
  const unique = variantOf(SOUL_FAIRY_SET, 'JACKET', '유니크', '일반')
  const changed = apply(
    NO_CHANGES,
    { type: 'change', slot: wrist, draft: { variantId: primeval.id } },
    { type: 'change', slot: dealerJacket, draft: { variantId: unique.id } }
  )

  expect(hasChanges(changed)).toBe(true)
  expect(
    apply(
      changed,
      { type: 'change', slot: wrist, draft: { variantId: null } },
      { type: 'change', slot: dealerJacket, draft: { variantId: consecrated.id } }
    )
  ).toEqual(NO_CHANGES)
})

it('닫힌 선택 칸의 아이템은 방어구 5부위가 모두 축성이면 공용 이름 아이템이고, 하나를 바꾸면 축성 아이템과 세트 이름 아이템이다', () => {
  const corroded = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '잠식')
  const worn = resolvedItemsOf(dealerRows, NO_CHANGES)
  const broken = resolvedItemsOf(
    dealerRows,
    apply(NO_CHANGES, { type: 'change', slot: dealerJacket, draft: { variantId: corroded.id } })
  )

  expect([worn.JACKET?.itemName, worn.AMULET?.itemName, worn.SUPPORT?.itemName]).toEqual([
    '긍휼 속 자비의 상의',
    '성스러운 믿음의 목걸이',
    '초연한 청렴의 보조장비'
  ])
  expect(broken.JACKET).toEqual({
    itemId: corroded.item.itemId,
    itemName: corroded.item.itemName,
    rarity: 'epic'
  })
  expect(broken.SHOULDER?.itemName).toBe(
    variantOf(SOUL_FAIRY_SET, 'SHOULDER', '에픽', '축성').item.itemName
  )
  expect(broken.AMULET?.itemName).toBe(
    variantOf(SOUL_FAIRY_SET, 'AMULET', '태초', '일반').item.itemName
  )
  expect(broken.SHOULDER?.itemName).toMatch(/^축성 : /)
})

it('선택지에 없는 착용 아이템을 그대로 둔 부위는 닫힌 선택 칸의 아이템을 따로 구하지 않는다', () => {
  expect(resolvedItemsOf(bufferRows, NO_CHANGES).WRIST).toBeUndefined()
})

const dealerSet = toEquipmentSet(characterDetailFixture('dealer'))!

function switchSet(changes: SimulatorChanges, rows: readonly SimulatorRow[], setItemId: string) {
  return apply(changes, { type: 'equipmentSet', rows, equipmentSet: dealerSet, setItemId })
}

it('장비 세트 줄은 세트 목록에 있는 세트 가운데 세트 포인트가 가장 큰 세트를 주 세트로 둔다', () => {
  expect(dealerSet.mainSetId).toBe(SOUL_FAIRY_SET)
  expect(dealerSet.sets).toHaveLength(13)
  expect(toEquipmentSet(withSets(bufferDetail, [pointed('unlisted-set', 9_999)]))).toMatchObject({
    mainSetId: null,
    rarity: null
  })
})

it('차원 속의 이야기 세트는 장비 세트 선택에 없고, 골라도 세트가 바뀌지 않는다', () => {
  expect(selectableEquipmentSetsOf(dealerSet).map(({ setItemId }) => setItemId)).not.toContain(
    DIMENSION_SET
  )
  expect(selectableEquipmentSetsOf(dealerSet)).toHaveLength(12)
  expect(switchSet(NO_CHANGES, dealerRows, DIMENSION_SET)).toBe(NO_CHANGES)
})

it('차원 속의 이야기 세트를 주 세트로 낀 캐릭터는 장비 세트 줄에 그 세트를 그대로 둔다', () => {
  expect(toEquipmentSet(withSets(bufferDetail, [pointed(DIMENSION_SET, 9_999)]))).toMatchObject({
    mainSetId: DIMENSION_SET,
    point: 9_999
  })
})

it('장비 세트를 고르면 11부위의 선택지와 기준 아이템이 그 세트의 같은 등급, 같은 종류가 되고 세트만 요청한다', () => {
  const changed = switchSet(NO_CHANGES, dealerRows, SHADOW_SET)
  const rows = rowsInEquipmentSet(dealerRows, changed.equipmentSet)
  const slots = slotsOf(rows)
  const jacket = slotOf(slots, 'JACKET')
  const earring = slotOf(slots, 'EARRING')

  expect(changed.equipmentSet).toBe(SHADOW_SET)
  expect(slotOf(slots, 'WEAPON')).toEqual(weapon)
  expect(idsOf(jacket.variants)).toEqual(idsOf(equipmentVariantsOf(SHADOW_SET, 'JACKET')))
  expect(jacket.wornVariantId).toBe(variantOf(SHADOW_SET, 'JACKET', '에픽', '축성').id)
  expect(earring.wornVariantId).toBe(variantOf(SHADOW_SET, 'EARRING', '에픽', '일반').id)
  expect(resolvedItemsOf(rows, changed).JACKET?.itemId).toBe(
    variantOf(SHADOW_SET, 'JACKET', '에픽', '축성').consecrated?.itemId
  )
  expect(simulationBody(rows, null, changed)).toEqual({ equipmentSet: SHADOW_SET, equipment: [] })
  expect(switchSet(changed, dealerRows, SOUL_FAIRY_SET)).toEqual(NO_CHANGES)
})

it('장비 세트를 고른 뒤 바꾼 부위의 등급은 새 세트의 선택지 id로 요청한다', () => {
  const corroded = variantOf(SHADOW_SET, 'JACKET', '에픽', '잠식')
  const switched = switchSet(NO_CHANGES, dealerRows, SHADOW_SET)
  const rows = rowsInEquipmentSet(dealerRows, switched.equipmentSet)
  const jacket = slotOf(slotsOf(rows), 'JACKET')
  const changed = apply(switched, {
    type: 'change',
    slot: jacket,
    draft: { variantId: corroded.id }
  })

  expect(simulationBody(rows, null, changed)).toEqual({
    equipmentSet: SHADOW_SET,
    equipment: [
      {
        slotId: 'JACKET',
        reinforce: 0,
        amplified: false,
        enchantId: null,
        variantId: corroded.id,
        tune: 0,
        potency: null,
        release: null
      }
    ]
  })
})

it('장비 세트를 바꾸면 부위에서 고른 등급을 새 세트의 같은 등급으로 옮기고 마법부여와 조율은 유지한다', () => {
  const enchantId = DEALER_EARRING_FINAL
  const legendary = variantOf(SOUL_FAIRY_SET, 'EARRING', '레전더리', '일반')
  const before = apply(
    NO_CHANGES,
    { type: 'change', slot: dealerEarring, draft: { enchantId } },
    { type: 'change', slot: dealerEarring, draft: { tune: 2 } },
    { type: 'change', slot: dealerEarring, draft: { variantId: legendary.id } }
  )
  const changed = switchSet(before, dealerRows, SHADOW_SET)
  const rows = rowsInEquipmentSet(dealerRows, changed.equipmentSet)

  const movedLegendary = variantOf(SHADOW_SET, 'EARRING', '레전더리', '일반').id

  expect(changed.equipment.EARRING).toEqual({
    reinforce: 8,
    amplified: true,
    enchantId,
    variantId: movedLegendary,
    tune: 2,
    potency: null,
    release: null
  })
  expect(simulationBody(rows, null, changed).equipment).toEqual([
    {
      slotId: 'EARRING',
      reinforce: 8,
      amplified: true,
      enchantId,
      variantId: movedLegendary,
      tune: 2,
      potency: null,
      release: null
    }
  ])
})

it('장비 세트를 바꿔도 부위에서 고른 유일 장비와 정밀도는 그대로 둔다', () => {
  const exalted = variantOf(SOUL_FAIRY_SET, 'EARRING', '태초', '유일')
  const before = apply(
    NO_CHANGES,
    { type: 'change', slot: dealerEarring, draft: { variantId: exalted.id } },
    { type: 'change', slot: dealerEarring, draft: { potency: 60 } }
  )
  const changed = switchSet(before, dealerRows, SHADOW_SET)

  expect(changed.equipment.EARRING).toMatchObject({ variantId: exalted.id, tune: 0, potency: 60 })
})

it('세트가 섞인 캐릭터는 주 세트를 골라도 다른 세트의 부위가 그 세트로 옮겨 가 세트를 요청하고, 바뀌는 부위가 없으면 고르지 않은 것으로 둔다', () => {
  const shadowJacket = variantOf(SHADOW_SET, 'JACKET', '에픽', '일반')
  const mixed = withItem(characterDetailFixture('dealer'), 'JACKET', {
    itemId: shadowJacket.item.itemId,
    itemName: shadowJacket.item.itemName,
    setItemId: SHADOW_SET
  })
  const rows = toSimulatorRows(mixed, loadedEnchantOptions)
  const mixedSet = toEquipmentSet(mixed)!
  const changed = apply(NO_CHANGES, {
    type: 'equipmentSet',
    rows,
    equipmentSet: mixedSet,
    setItemId: SOUL_FAIRY_SET
  })
  const jacket = slotOf(slotsOf(rowsInEquipmentSet(rows, changed.equipmentSet)), 'JACKET')

  expect(mixedSet.mainSetId).toBe(SOUL_FAIRY_SET)
  expect(changed.equipmentSet).toBe(SOUL_FAIRY_SET)
  expect(jacket.wornVariantId).toBe(variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '일반').id)
  expect(simulationBody(rows, null, changed)).toEqual({
    equipmentSet: SOUL_FAIRY_SET,
    equipment: []
  })
  expect(switchSet(NO_CHANGES, dealerRows, SOUL_FAIRY_SET)).toEqual(NO_CHANGES)
})

it('장비 세트를 바꿔도 선택지에 없는 착용 아이템은 그대로 두고 새 세트의 선택지를 둔다', () => {
  const bufferSetChanges = apply(NO_CHANGES, {
    type: 'equipmentSet',
    rows: bufferRows,
    equipmentSet: toEquipmentSet(bufferDetail)!,
    setItemId: SHADOW_SET
  })
  const wrist = slotOf(
    slotsOf(rowsInEquipmentSet(bufferRows, bufferSetChanges.equipmentSet)),
    'WRIST'
  )

  expect(wrist.wornVariantId).toBeNull()
  expect(idsOf(wrist.variants)).toEqual(idsOf(equipmentVariantsOf(SHADOW_SET, 'WRIST')))
})

it('선택지에 없는 착용 무기는 그 무기의 최대 단계까지 조율을 받아 tune만 요청하고, 조율할 수 없는 무기는 받지 않는다', () => {
  const rows = toSimulatorRows(
    withItem(characterDetailFixture('dealer'), 'WEAPON', {
      itemId: 'unlisted-weapon',
      itemName: 'Beast-Saw'
    }),
    loadedEnchantOptions
  )
  const tunable = slotOf(slotsOf(rows), 'WEAPON')
  const changed = apply(NO_CHANGES, { type: 'change', slot: tunable, draft: { tune: 2 } })

  expect(tuneLimitOf(tunable, null)).toBe(3)
  expect(tuneLimitOf(weapon, null)).toBe(0)
  expect(simulationBody(rows, null, changed).equipment).toEqual([
    {
      slotId: 'WEAPON',
      reinforce: 10,
      amplified: false,
      enchantId: null,
      variantId: null,
      tune: 2,
      potency: null,
      release: null
    }
  ])
  expect(apply(NO_CHANGES, { type: 'change', slot: tunable, draft: { tune: 4 } })).toEqual(
    NO_CHANGES
  )
})

const SCYTHE = {
  legacyPrimeval: '413aebce4d4cc7c7346aa6e32e27a6dd',
  releasePending: '6aeca595f1b6f1c33e28f8d51c3f5b89'
}
// 버퍼 fixture는 선현궁 에픽 기본 계열 무기(시크릿 듀엣)를 낀다.
const HARP_RELEASE = 'da48e7a57b27009cc0cc7765722edca2'

function weaponChange(fields: Partial<SimulationChange>): SimulationChange {
  return {
    slotId: 'WEAPON',
    reinforce: 10,
    amplified: false,
    enchantId: null,
    ...KEPT_ITEM,
    ...fields
  }
}

it('무기는 착용한 무기 종류의 선택지를 목록 순서대로 계열 이름과 등급으로 두고 착용 무기를 고른 상태다', () => {
  expect(weapon.weaponTypes[0]!.variants.map(({ name, rarity }) => [name, rarity])).toEqual([
    ['유니크', 'unique'],
    ['레거시', 'legendary'],
    ['태초의 별', 'legendary'],
    ['레거시', 'epic'],
    ['태초의 별', 'epic'],
    ['레거시', 'primordial'],
    [TUNED_WEAPON_NAME, 'primordial'],
    ['디거시', 'primordial'],
    ['태초의 별', 'primordial']
  ])
  expect(weapon.wornVariantId).toBe(SCYTHE_RELEASE)
  expect(weapon.wornRelease).toBe(100)
  expect(resolvedItemsOf(dealerRows, NO_CHANGES).WEAPON?.itemName).toBe('디거시')
})

it('디거시에서 레거시로 바꾸면 해방 수치를 비우고 조율을 열며, 디거시로 돌아오면 착용한 수치로 되돌린다', () => {
  const legacy = apply(NO_CHANGES, {
    type: 'change',
    slot: weapon,
    draft: { variantId: SCYTHE.legacyPrimeval }
  })

  expect(draftOf(weapon, legacy)).toMatchObject({ tune: 0, release: null })
  expect(tuneLimitOf(weapon, SCYTHE.legacyPrimeval)).toBe(3)
  expect(simulationBody(dealerRows, null, legacy).equipment).toEqual([
    weaponChange({ variantId: SCYTHE.legacyPrimeval, tune: 0 })
  ])
  expect(
    apply(legacy, { type: 'change', slot: weapon, draft: { variantId: SCYTHE_RELEASE } })
  ).toEqual(NO_CHANGES)
})

it('해방 수치는 해방 계열에서만 0부터 100까지 정수로 받고, 100 미만이면 "억압 - " 아이템이 된다', () => {
  const lowered = apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { release: 81 } })
  const legacy = apply(NO_CHANGES, {
    type: 'change',
    slot: weapon,
    draft: { variantId: SCYTHE.legacyPrimeval }
  })

  expect(simulationBody(dealerRows, null, lowered).equipment).toEqual([
    weaponChange({ release: 81 })
  ])
  expect(resolvedItemsOf(dealerRows, lowered).WEAPON).toEqual({
    itemId: SCYTHE.releasePending,
    itemName: '디거시',
    rarity: 'primordial'
  })
  for (const release of [101, -1, 50.5]) {
    expect(apply(NO_CHANGES, { type: 'change', slot: weapon, draft: { release } })).toEqual(
      NO_CHANGES
    )
  }
  expect(apply(legacy, { type: 'change', slot: weapon, draft: { release: 50 } })).toEqual(legacy)
})

it('해방 계열이 아닌 무기를 디거시로 바꾸면 해방 수치 100에서 시작하고 함께 요청한다', () => {
  const bufferWeapon = slotOf(bufferSlots, 'WEAPON')
  const changed = apply(NO_CHANGES, {
    type: 'change',
    slot: bufferWeapon,
    draft: { variantId: HARP_RELEASE }
  })

  expect(bufferWeapon.wornRelease).toBeNull()
  expect(simulationBody(bufferRows, null, changed).equipment).toEqual([
    weaponChange({ reinforce: 0, variantId: HARP_RELEASE, release: 100 })
  ])
})

it('"억압 - " 아이템을 낀 무기는 디거시를 고른 상태로 착용한 해방 수치에서 시작하고, 100으로 올리면 해방 아이템이 된다', () => {
  const rows = toSimulatorRows(
    withItem(characterDetailFixture('dealer'), 'WEAPON', {
      itemId: SCYTHE.releasePending,
      itemName: '억압 - 재앙의 송곳니',
      weaponRelease: { value: 81 }
    }),
    loadedEnchantOptions
  )
  const pending = slotOf(slotsOf(rows), 'WEAPON')
  const full = apply(NO_CHANGES, { type: 'change', slot: pending, draft: { release: 100 } })

  expect(draftOf(pending, NO_CHANGES)).toMatchObject({ variantId: SCYTHE_RELEASE, release: 81 })
  expect(resolvedItemsOf(rows, full).WEAPON?.itemId).toBe(SCYTHE_RELEASE)
  expect(simulationBody(rows, null, full).equipment).toEqual([weaponChange({ release: 100 })])
})

it('초기화하면 고른 장비 세트도 지운다', () => {
  const changed = switchSet(NO_CHANGES, dealerRows, SHADOW_SET)

  expect(hasChanges(changed)).toBe(true)
  expect(apply(changed, { type: 'reset' })).toEqual(NO_CHANGES)
})

it('장비 세트를 골라도 선택지 밖 착용 아이템을 낀 부위는 조율까지 그대로 두고 요청에 넣지 않는다', () => {
  const detail = withItem(bufferDetail, 'WRIST', { tune: [{ level: 2, setPoint: 235 }] })
  const rows = toSimulatorRows(detail, loadedEnchantOptions)
  const changed = apply(NO_CHANGES, {
    type: 'equipmentSet',
    rows,
    equipmentSet: toEquipmentSet(detail)!,
    setItemId: SHADOW_SET
  })
  const viewRows = rowsInEquipmentSet(rows, changed.equipmentSet)
  const wrist = slotOf(slotsOf(viewRows), 'WRIST')

  expect(changed.equipment.WRIST).toBeUndefined()
  expect(draftOf(wrist, changed)).toMatchObject({ variantId: null, tune: 2 })
  expect(simulationBody(viewRows, null, changed)).toEqual({
    equipmentSet: SHADOW_SET,
    equipment: []
  })
})

const dealerSwitching = toSimulatorSwitching(characterDetailFixture('dealer'), 'dealer')!

it('스위칭 레벨은 고른 레벨만 요청에 싣고, 지금 레벨로 돌아오거나 고를 수 없는 레벨이면 바꾼 것이 없다', () => {
  const changed = apply(NO_CHANGES, { type: 'buffLevel', switching: dealerSwitching, level: 20 })

  expect(simulationBody([], null, changed)).toEqual({ equipment: [], buffLevel: 20 })
  expect(hasChanges(changed)).toBe(true)
  expect(apply(changed, { type: 'buffLevel', switching: dealerSwitching, level: 16 })).toEqual(
    NO_CHANGES
  )
  expect(apply(NO_CHANGES, { type: 'buffLevel', switching: dealerSwitching, level: 21 })).toEqual(
    NO_CHANGES
  )
  expect(apply(changed, { type: 'buffLevel', switching: dealerSwitching, level: 9 })).toEqual(
    changed
  )
})

it('짙편린 부위 수는 고른 수만 요청에 싣고, 지금 등록한 수로 돌아오거나 0~12 밖이면 바꾼 것이 없다', () => {
  const action = (count: number) =>
    ({ type: 'switchingEquipment', switching: dealerSwitching, count }) as const
  const changed = apply(NO_CHANGES, action(12))

  expect(simulationBody([], null, changed)).toEqual({ equipment: [], switchingEquipment: 12 })
  expect(hasChanges(changed)).toBe(true)
  expect(apply(changed, action(0))).toEqual(NO_CHANGES)
  expect(apply(NO_CHANGES, action(13))).toEqual(NO_CHANGES)
  expect(apply(changed, action(-1))).toEqual(changed)
})

it('아바타는 종결 아바타와 엠블렘을 고르면 프리셋을 요청에 싣고, 현재 착용 아바타로 돌아오면 바꾼 것이 없다', () => {
  const changed = apply(NO_CHANGES, { type: 'avatarPreset', preset: 'best' })

  expect(simulationBody([], null, changed)).toEqual({ equipment: [], avatarPreset: 'best' })
  expect(hasChanges(changed)).toBe(true)
  expect(apply(changed, { type: 'avatarPreset', preset: null })).toEqual(NO_CHANGES)
})

it('무기를 끼지 않은 캐릭터는 무기 줄을 비어 있음으로 두고, 직업이 낄 수 있는 종류마다 무기 선택지를 둔다', () => {
  // 딜러 fixture 캐릭터는 프리스트다.
  const slots = slotsOf(
    toSimulatorRows(withoutWeapon(characterDetailFixture('dealer')), loadedEnchantOptions)
  )
  const unworn = slots[0]!

  expect(slots.map(({ slotId }) => slotId)).toEqual(GRADE_SLOTS)
  expect(unworn).toMatchObject({
    itemId: null,
    itemName: EMPTY_SLOT_NAME,
    reinforceEditable: true
  })
  expect(unworn.weaponTypes.map(({ type }) => type)).toEqual([
    '낫',
    '배틀액스',
    '십자가',
    '염주',
    '토템'
  ])
  expect(unworn.variants.map(({ id }) => id)).toEqual(
    unworn.weaponTypes.flatMap(({ variants }) => variants.map(({ id }) => id))
  )
  expect(unworn.weaponTypes.map(({ variants }) => variants.length)).toEqual([9, 9, 9, 9, 9])
})

const ROSARY_RELEASE = '65da5c13fb2ff7e870a85159c6f669f8'

it('무기를 낀 캐릭터도 전직이 낄 수 있는 종류마다 선택지를 두고, 착용한 종류를 앞에 둔다', () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'WEAPON'
      ? { ...item, itemId: ROSARY_RELEASE, itemName: '일루젼 베놈 로저리', itemTypeDetail: '염주' }
      : item
  )
  const rows = toSimulatorRows(
    { ...detail, equipment: { ...detail.equipment, equipment } },
    loadedEnchantOptions
  )
  const rosary = slotOf(slotsOf(rows), 'WEAPON')

  expect(rosary.weaponTypes.map(({ type }) => type)).toEqual([
    '염주',
    '낫',
    '배틀액스',
    '십자가',
    '토템'
  ])
  expect(rosary.variants.map(({ id }) => id)).toEqual(
    rosary.weaponTypes.flatMap(({ variants }) => variants.map(({ id }) => id))
  )
  expect(rosary.wornVariantId).toBe(ROSARY_RELEASE)
})

it('다른 무기 종류로 옮기면 등급, 계열, 조율 완료 여부가 같은 선택지를, 계열이 없으면 같은 등급의 선택지를 고르고, 고른 무기가 없으면 고르지 않는다', () => {
  const rosaryType = weapon.weaponTypes.find(({ type }) => type === '염주')!

  expect(closestWeaponOf(weapon, rosaryType, SCYTHE_RELEASE)?.id).toBe(ROSARY_RELEASE)
  // 검은 질병의 소울 프레데터에서 검은 질병의 폴링 스타 로저리로 옮긴다.
  expect(closestWeaponOf(weapon, rosaryType, '4594a10b84a066d7a78477f9ddd4f142')?.id).toBe(
    'f0cdf9f53194fce86e610ace64f00c8e'
  )
  expect(closestWeaponOf(weapon, rosaryType, null)).toBeUndefined()

  // 쌍검처럼 레전더리 태초의 별이 없는 종류로 옮기면 같은 레전더리의 레거시를 고른다.
  const withoutLegendaryStar = {
    ...rosaryType,
    variants: rosaryType.variants.filter(({ id }) => id !== '8b511fc80547bb9a0162a50ca8ba868a')
  }
  expect(
    closestWeaponOf(weapon, withoutLegendaryStar, '508bbec61115ad4ef437fb2a28a2cc2b')?.id
  ).toBe('3783cfe464239a5812cd6d0581068d11')
})

it('착용한 해방 수치가 낮은 디거시에서 다른 종류의 디거시로 옮기면 해방 수치는 100에서 시작하고, 착용 무기로 돌아오면 착용한 수치다', () => {
  const rows = toSimulatorRows(
    withItem(characterDetailFixture('dealer'), 'WEAPON', {
      itemId: SCYTHE.releasePending,
      itemName: '억압 - 재앙의 송곳니',
      weaponRelease: { value: 81 }
    }),
    loadedEnchantOptions
  )
  const pending = slotOf(slotsOf(rows), 'WEAPON')
  const rosary = apply(NO_CHANGES, {
    type: 'change',
    slot: pending,
    draft: { variantId: ROSARY_RELEASE }
  })
  const back = apply(rosary, {
    type: 'change',
    slot: pending,
    draft: { variantId: SCYTHE_RELEASE }
  })

  expect(pending.wornWeaponType).toBe('낫')
  expect(simulationBody(rows, null, rosary).equipment).toEqual([
    weaponChange({ variantId: ROSARY_RELEASE, release: 100 })
  ])
  expect(draftOf(pending, back)).toMatchObject({ variantId: SCYTHE_RELEASE, release: 81 })
})

it('직업이 무기 종류 표에 없으면 비어 있는 무기 줄에 선택지를 두지 않는다', () => {
  const detail = withoutWeapon(characterDetailFixture('dealer'))
  const unknown = { ...detail, character: { ...detail.character, jobGrowId: 'unknown-grow' } }
  const unworn = slotOf(slotsOf(toSimulatorRows(unknown, loadedEnchantOptions)), 'WEAPON')

  expect(unworn).toMatchObject({ empty: true, variants: [], weaponTypes: [] })
})

it('비어 있는 장비 부위는 주 세트의 선택지를 두고, 고르면 강화, 마법부여 없이 그 선택지를 보낸다', () => {
  const detail = characterDetailFixture('dealer')
  const bare = {
    ...detail,
    equipment: {
      ...detail.equipment,
      equipment: detail.equipment.equipment.filter(({ slotId }) => slotId !== 'JACKET')
    }
  }
  const rows = toSimulatorRows(bare, loadedEnchantOptions)
  const jacket = slotOf(slotsOf(rows), 'JACKET')
  const epic = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '일반')
  const chosen = apply(NO_CHANGES, { type: 'change', slot: jacket, draft: { variantId: epic.id } })

  expect(slotsOf(rows).map(({ slotId }) => slotId)).toEqual(GRADE_SLOTS)
  expect(jacket).toMatchObject({ empty: true, itemName: EMPTY_SLOT_NAME, slotName: '상의' })
  expect(jacket.variants.map(({ id }) => id)).toEqual(
    equipmentVariantsOf(SOUL_FAIRY_SET, 'JACKET').map(({ id }) => id)
  )
  expect(simulationBody(rows, null, chosen).equipment).toEqual([
    {
      slotId: 'JACKET',
      reinforce: 0,
      amplified: false,
      enchantId: null,
      variantId: epic.id,
      tune: 0,
      potency: null,
      release: null
    }
  ])
})

it('비어 있는 장비 부위는 아이템을 고른 뒤에만 강화, 증폭, 마법부여를 싣고, 비어 있음으로 되돌리면 함께 뺀다', () => {
  const detail = characterDetailFixture('dealer')
  const bare = {
    ...detail,
    equipment: {
      ...detail.equipment,
      equipment: detail.equipment.equipment.filter(({ slotId }) => slotId !== 'JACKET')
    }
  }
  const rows = toSimulatorRows(bare, loadedEnchantOptions)
  const jacket = slotOf(slotsOf(rows), 'JACKET')
  const epic = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '일반')
  const enchantId = jacket.enchantChoices[0]!.id
  const loaded = { reinforce: 10, amplified: true, enchantId }

  const unchosen = apply(NO_CHANGES, { type: 'change', slot: jacket, draft: loaded })
  const chosen = apply(
    NO_CHANGES,
    { type: 'change', slot: jacket, draft: { variantId: epic.id } },
    {
      type: 'change',
      slot: jacket,
      draft: loaded
    }
  )
  const cleared = apply(chosen, { type: 'change', slot: jacket, draft: { variantId: null } })

  expect(unchosen).toEqual(NO_CHANGES)
  expect(simulationBody(rows, null, chosen).equipment).toEqual([
    expect.objectContaining({ slotId: 'JACKET', variantId: epic.id, ...loaded })
  ])
  expect(cleared.equipment).toEqual({})
})

it('무기를 끼지 않은 캐릭터가 무기를 고르면 강화, 마법부여 없이 그 선택지와 조율, 해방 수치를 보낸다', () => {
  const rows = toSimulatorRows(
    withoutWeapon(characterDetailFixture('dealer')),
    loadedEnchantOptions
  )
  const unworn = slotOf(slotsOf(rows), 'WEAPON')
  const release = unworn.variants.find(({ weapon }) => weapon?.line === '해방')!
  const tunable = unworn.variants.find(({ maxTune }) => maxTune > 0)!
  const released = apply(NO_CHANGES, {
    type: 'change',
    slot: unworn,
    draft: { variantId: release.id }
  })
  const tuned = apply(
    NO_CHANGES,
    { type: 'change', slot: unworn, draft: { variantId: tunable.id } },
    { type: 'change', slot: unworn, draft: { tune: 2 } }
  )
  const added = { slotId: 'WEAPON', reinforce: 0, amplified: false, enchantId: null, potency: null }

  expect(simulationBody(rows, null, released).equipment).toEqual([
    { ...added, variantId: release.id, tune: null, release: 100 }
  ])
  expect(simulationBody(rows, null, tuned).equipment).toEqual([
    { ...added, variantId: tunable.id, tune: 2, release: null }
  ])
  expect(resolvedItemsOf(rows, tuned).WEAPON?.itemId).toBe(tunable.itemId)
  expect(apply(NO_CHANGES, { type: 'change', slot: unworn, draft: { reinforce: 10 } })).toEqual(
    NO_CHANGES
  )
})

it('장비가 모두 비어 주 세트가 없어도 세트를 고르면 빈 11부위를 그 세트에서 등급이 가장 높은 일반 장비로 채운다', () => {
  const detail = characterDetailFixture('dealer')
  const emptied = {
    ...detail,
    equipment: {
      equipment: detail.equipment.equipment.filter(({ slotId }) => slotId === 'TITLE'),
      setItemInfo: []
    }
  }
  const rows = toSimulatorRows(emptied, loadedEnchantOptions)
  const equipmentSet = toEquipmentSet(emptied)
  const chosen = apply(NO_CHANGES, {
    type: 'equipmentSet',
    rows,
    equipmentSet,
    setItemId: SOUL_FAIRY_SET
  })
  const items = resolvedItemsOf(rowsInEquipmentSet(rows, chosen.equipmentSet), chosen)

  expect(equipmentSet.mainSetId).toBeNull()
  expect(slotOf(slotsOf(rows), 'JACKET').variants).toEqual([])
  expect(chosen.equipmentSet).toBe(SOUL_FAIRY_SET)
  // 이 세트의 일반 장비는 장신구 3부위만 태초가 있고 나머지 8부위는 에픽이 가장 높다.
  for (const slotId of EQUIPMENT_VARIANT_SLOTS) {
    const rarity = ['AMULET', 'WRIST', 'RING'].includes(slotId) ? '태초' : '에픽'
    expect(items[slotId]?.itemId, slotId).toBe(
      variantOf(SOUL_FAIRY_SET, slotId, rarity, '일반').item.itemId
    )
  }
  expect(items.WEAPON).toBeUndefined()
  expect(simulationBody(rowsInEquipmentSet(rows, chosen.equipmentSet), null, chosen)).toEqual({
    equipmentSet: SOUL_FAIRY_SET,
    equipment: []
  })
})
