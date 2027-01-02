// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { loadedEnchantOptions } from '#pages/character-simulator/api/enchant-options.fixture'
import { fromBase64Url, toBase64Url } from '#shared/lib/base64url'
import { draftOf, NO_CHANGES, toEquipmentSet, toSimulatorRows } from './simulator-draft'
import { type SimulatorHistory, simulatorHistoryReducer as edit } from './simulator-history'
import { crystalCountsOf, toSimulatorOath } from './simulator-oath'
import { encodeChanges, restoreChanges } from './simulator-share'

const detail = characterDetailFixture('dealer')
const oath = toSimulatorOath(detail)
const rows = toSimulatorRows(detail, loadedEnchantOptions)
const slots = rows.flatMap((row) => (row.kind === 'equipment' ? [row.slot] : []))
const weapon = slots.find(({ slotId }) => slotId === 'WEAPON')!
const armor = rows.filter(
  (row) =>
    row.kind === 'equipment' &&
    ['JACKET', 'PANTS', 'WAIST', 'SHOULDER', 'SHOES'].includes(row.slot.slotId)
)
const context = {
  wornRows: rows,
  wornOath: oath,
  equipmentSet: toEquipmentSet(detail),
  avatarPresetAvailable: true,
  switching: null
}
const initial: SimulatorHistory = { changes: NO_CHANGES, previous: [] }
const single = edit(initial, { type: 'change', slot: weapon, draft: { reinforce: 14 } })

it('단일 변경, 방어구 5개 증폭, 결정 조합, 교환, 프리셋을 각각 한 번에 되돌리고 같은 값은 건너뛴다', () => {
  const bulk = edit(single, {
    type: 'bulk',
    rows: armor,
    oath,
    bulk: { kind: 'reinforce', reinforce: 13, amplified: true }
  })
  const combined = edit(bulk, {
    type: 'combineCrystals',
    oath,
    combination: { primeval: 3, grade: '레전더리', tune: 2 }
  })
  const swapped = edit(combined, { type: 'swapPrimeval', oath, from: 8, to: 0 })
  const loaded = edit(swapped, { type: 'loadPreset', changes: single.changes, context })
  const same = edit(loaded, { type: 'change', slot: weapon, draft: { reinforce: 14 } })

  expect(single.changes.equipment.WEAPON?.reinforce).toBe(14)
  expect(Object.keys(bulk.changes.equipment).toSorted()).toEqual([
    'JACKET',
    'PANTS',
    'SHOES',
    'SHOULDER',
    'WAIST',
    'WEAPON'
  ])
  expect(bulk.changes.equipment.PANTS).toMatchObject({ reinforce: 13, amplified: true })
  expect(crystalCountsOf(oath, combined.changes.oath).legendary).toBe(8)
  expect(swapped.changes.oath.crystals[0].tune).toBe(0)
  expect(loaded.changes).toEqual(single.changes)

  let current = same
  for (const expected of [swapped, combined, bulk, single, initial]) {
    current = edit(current, { type: 'undo' })
    expect(current.changes).toEqual(expected.changes)
  }
  expect(edit(current, { type: 'undo' })).toEqual(initial)
})

it('새 착용 기준에서 수정하지 않은 부위는 새 값을 따르고 더 이상 가능한 변경이 없으면 이전 기록도 비운다', () => {
  const wornRows = rows.map((row) =>
    row.kind === 'equipment' ? { ...row, slot: { ...row.slot, reinforce: 11 } } : row
  )
  const refreshed = edit(single, { type: 'refresh', context: { ...context, wornRows } })
  const loaded = edit(initial, {
    type: 'loadPreset',
    changes: single.changes,
    context: { ...context, wornRows }
  })
  const jacket = wornRows.flatMap((row) =>
    row.kind === 'equipment' && row.slot.slotId === 'JACKET' ? [row.slot] : []
  )[0]
  expect(loaded.changes).toEqual(refreshed.changes)
  expect(draftOf(jacket, loaded.changes).reinforce).toBe(11)
  expect(refreshed.changes.equipment.WEAPON?.reinforce).toBe(14)
  expect(edit(refreshed, { type: 'undo' })).toEqual(refreshed)

  const locked = wornRows.map((row) =>
    row.kind === 'equipment' ? { ...row, slot: { ...row.slot, reinforceEditable: false } } : row
  )
  expect(edit(single, { type: 'refresh', context: { ...context, wornRows: locked } })).toEqual(
    initial
  )
})

it('스킬과 플래티넘 필드가 없는 예전 공유 주소를 읽고 새 주소에는 기록과 프리셋 버전을 넣지 않는다', () => {
  const legacy = {
    equipmentSet: null,
    equipment: {
      WEAPON: {
        reinforce: 14,
        amplified: false,
        enchantId: null,
        variantId: '89c42c1d02e6749244ce518e9b34e1c7',
        tune: 0,
        potency: null,
        release: 100
      }
    },
    slotItems: {},
    avatarPreset: null,
    buffLevel: null,
    switchingEquipment: null,
    oath: { set: null, body: null, crystals: {}, upgrade: null }
  }
  const restored = restoreChanges(context, toBase64Url(JSON.stringify(legacy)))
  expect(restored).toEqual(single.changes)
  expect(JSON.parse(fromBase64Url(encodeChanges(restored)!))).toEqual(single.changes)
  const swapped = edit(single, { type: 'swapPrimeval', oath, from: 8, to: 0 })
  expect(restoreChanges(context, encodeChanges(swapped.changes))).toEqual(swapped.changes)
})
