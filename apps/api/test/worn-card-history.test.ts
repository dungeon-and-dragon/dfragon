import assert from 'node:assert/strict'
import test from 'node:test'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import { readEngineInput } from '@dfragon/server-core/test/score-fixtures.js'
import {
  indexEnchantCards,
  type SectionSnapshot,
  wornCardFameFromHistory
} from '../src/domain/equipment-simulation/index.js'
import { TEST_ENCHANT_CARDS } from './fixtures/enchant-cards.js'

// 반지의 모든 속성 강화 25와 26은 명성이 130, 156인 카드가 같은 옵션이다.
const ALL_ELEMENT_25 = { status: [{ name: '모든 속성 강화', value: 25 }] }
const ALL_ELEMENT_26 = { status: [{ name: '모든 속성 강화', value: 26 }] }
const WORN_FAME = 77_045
const CARDS = indexEnchantCards(TEST_ENCHANT_CARDS)

const { equipment } = readEngineInput('dealer-blade')

function equipmentWith(ring: Partial<CharacterPayload>): CharacterPayload {
  const slots = (equipment.equipment as CharacterPayload[]).map((slot) => {
    if (slot.slotId !== 'RING') {
      return slot
    }

    return { ...slot, ...ring }
  })

  return { ...equipment, equipment: slots }
}

function row(section: string, at: string, data: unknown): SectionSnapshot {
  return { section, observedAt: new Date(at), data }
}

function status(fame: number) {
  return { status: [{ name: '모험가 명성', value: fame }] }
}

function attachedHistory(fameChange: number, attachedAt = '2026-11-20T00:00:00Z') {
  return [
    row('equipment', '2026-11-10T00:00:00Z', equipmentWith({ enchant: undefined })),
    row('status', '2026-11-10T00:00:00Z', status(WORN_FAME - fameChange)),
    row('equipment', attachedAt, equipmentWith({ enchant: ALL_ELEMENT_26 })),
    row('status', attachedAt, status(WORN_FAME))
  ]
}

test('카드를 바른 수집의 명성 변화와 맞는 후보 하나로 착용 카드 명성을 정한다', () => {
  assert.equal(wornCardFameFromHistory(CARDS, attachedHistory(156), 'RING', ALL_ELEMENT_26), 156)
  assert.equal(wornCardFameFromHistory(CARDS, attachedHistory(130), 'RING', ALL_ELEMENT_26), 130)
})

test('명성 변화와 맞는 후보가 없으면 정하지 못한다', () => {
  assert.equal(wornCardFameFromHistory(CARDS, attachedHistory(0), 'RING', ALL_ELEMENT_26), null)
})

test('옛 카드도 후보가 여럿이면 앞뒤 조합이 명성 변화와 맞는 하나일 때만 정한다', () => {
  const swapped = (fameChange: number) => [
    row('equipment', '2026-11-10T00:00:00Z', equipmentWith({ enchant: ALL_ELEMENT_25 })),
    row('status', '2026-11-10T00:00:00Z', status(WORN_FAME - fameChange)),
    row('equipment', '2026-11-20T00:00:00Z', equipmentWith({ enchant: ALL_ELEMENT_26 })),
    row('status', '2026-11-20T00:00:00Z', status(WORN_FAME))
  ]

  assert.equal(wornCardFameFromHistory(CARDS, swapped(26), 'RING', ALL_ELEMENT_26), 156)
  assert.equal(wornCardFameFromHistory(CARDS, swapped(0), 'RING', ALL_ELEMENT_26), null)
})

test('카드를 바른 수집에서 다른 칸이나 다른 섹션이 함께 바뀌면 정하지 못한다', () => {
  const history = attachedHistory(156)
  const reinforced = history.with(2, {
    ...history[2]!,
    data: equipmentWith({ enchant: ALL_ELEMENT_26, reinforce: 12 })
  })
  const avatarChanged = [...history, row('avatar', '2026-11-20T00:00:00Z', {})]

  assert.equal(wornCardFameFromHistory(CARDS, reinforced, 'RING', ALL_ELEMENT_26), null)
  assert.equal(wornCardFameFromHistory(CARDS, avatarChanged, 'RING', ALL_ELEMENT_26), null)
})

// 2026-12-03 08시(UTC)부터 Neople 명성이 장비 변경을 반영하지 않는다.
test('명성이 장비 변경을 반영하지 않는 시각 뒤에 바른 카드는 정하지 못한다', () => {
  const history = attachedHistory(156, '2026-12-03T08:00:00Z')

  assert.equal(wornCardFameFromHistory(CARDS, history, 'RING', ALL_ELEMENT_26), null)
})

test('부위 카드가 마지막으로 바뀐 수집의 카드가 지금 카드와 다르면 정하지 못한다', () => {
  const history = attachedHistory(156)

  assert.equal(wornCardFameFromHistory(CARDS, history, 'RING', ALL_ELEMENT_25), null)
  assert.equal(wornCardFameFromHistory(CARDS, [], 'RING', ALL_ELEMENT_26), null)
})

// DB `jsonb`에서 읽은 마법부여는 키 순서가 Neople 응답과 다르다.
test('이력의 마법부여는 키 순서가 달라도 같은 카드로 본다', () => {
  const reordered = { status: [{ value: 26, name: '모든 속성 강화' }] }
  const history = attachedHistory(156).map((snapshot) => {
    if (
      snapshot.section !== 'equipment' ||
      snapshot.observedAt.getTime() !== Date.parse('2026-11-20T00:00:00Z')
    ) {
      return snapshot
    }

    return { ...snapshot, data: equipmentWith({ enchant: reordered }) }
  })

  assert.equal(wornCardFameFromHistory(CARDS, history, 'RING', ALL_ELEMENT_26), 156)
})
