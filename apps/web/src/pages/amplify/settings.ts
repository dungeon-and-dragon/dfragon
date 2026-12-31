import { z } from 'zod'
import {
  type EventRules,
  MAX_LEVEL,
  MAX_SLOTS,
  parseSettings,
  serializeSettings,
  type Settings,
  type Slot,
  type UpgradeKind
} from '#entities/amplify'
import type { CharacterDetailView } from '#entities/character'
import { AUCTION_NAMES, MAX_PRICE, type Overrides } from './market'

export const RUSH: EventRules = {
  discountPercent: {},
  chancePoints: { safe: { 5: 30, 6: 40, 7: 50, 8: 10, 9: 10, 10: 10 } }
}
export const BONUSES = { costume: '코스튬', secret: '강화의 비밀', title: '칭호' }
export type Bonus = keyof typeof BONUSES
const DEFAULTS: Record<UpgradeKind, Slot> = {
  amplify: { gear: 'other', current: 0, target: 11 },
  reinforce: { gear: 'weapon', current: 10, target: 12 }
}

export const PARTS = {
  WEAPON: '무기',
  JACKET: '상의',
  SHOULDER: '머리어깨',
  PANTS: '하의',
  SHOES: '신발',
  WAIST: '벨트',
  AMULET: '목걸이',
  WRIST: '팔찌',
  RING: '반지',
  SUPPORT: '보조장비',
  MAGIC_STON: '마법석',
  EARRING: '귀걸이'
}

const level = z.int().min(0).max(MAX_LEVEL)
const part = z
  .object({
    id: z.enum(Object.keys(PARTS) as (keyof typeof PARTS)[]),
    current: level,
    currentKind: z.enum(['amplify', 'reinforce']).optional().catch(undefined),
    amplify: level,
    reinforce: level
  })
  .refine((item) => item.current <= item.amplify && item.current <= item.reinforce)
const equipment = z
  .array(part)
  .min(1)
  .max(MAX_SLOTS)
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length)
export type Equipment = z.infer<typeof equipment>

export function equipmentOf(detail: CharacterDetailView) {
  const items = detail.equipment.equipment
  const rows: Equipment = []
  for (const id of Object.keys(PARTS) as (keyof typeof PARTS)[]) {
    const item = items.find((entry) => entry.slotId === id)
    if (!item?.itemId) {
      continue
    }
    const current = item.reinforce ?? 0
    if (!Number.isInteger(current) || current < 0 || current > MAX_LEVEL) {
      continue
    }
    rows.push({
      id,
      current,
      currentKind: item.amplificationName != null ? 'amplify' : 'reinforce',
      amplify: Math.max(current, DEFAULTS.amplify.target),
      reinforce: Math.max(current, DEFAULTS.reinforce.target)
    })
  }

  return rows
}

const price = z.int().min(0).max(MAX_PRICE).nullable().optional()
const overrides = z.object(
  Object.fromEntries(Object.values(AUCTION_NAMES).map((name) => [name, price]))
)
const bonuses = z.array(z.enum(Object.keys(BONUSES) as Bonus[])).max(3)
const extras = z.object({
  prices: overrides.catch({}),
  bonuses: bonuses.catch(['secret', 'title']),
  equipment: equipment.optional().catch(undefined)
})

export type CalculatorState = {
  kind: UpgradeKind
  preset: Settings['preset']
  slots: Record<UpgradeKind, Slot>
  bonuses: Bonus[]
  equipment?: Equipment
  prices: Overrides
}

export function readState(searchStr: string, search: unknown): CalculatorState {
  const kind = new URLSearchParams(searchStr).get('kind') === 'reinforce' ? 'reinforce' : 'amplify'
  const settings = parseSettings(searchStr, {
    kind,
    preset: 'amplifyRush',
    slots: [DEFAULTS[kind]]
  })
  const extra = extras.parse(search)

  return {
    ...extra,
    bonuses: [...new Set(extra.bonuses)],
    kind,
    preset: settings.preset,
    slots: { ...DEFAULTS, [kind]: settings.slots[0] }
  }
}

export function searchOf({ kind, preset, slots, bonuses, equipment, prices }: CalculatorState) {
  const params = serializeSettings({ kind, slots: [slots[kind]], preset })

  return {
    ...Object.fromEntries(new URLSearchParams(params)),
    bonuses,
    equipment,
    prices
  }
}

export type TargetSlot = Slot & { kind: UpgradeKind }

export function targetKind(item: Equipment[number], kind: UpgradeKind): UpgradeKind {
  if (item.id === 'WEAPON' && item.currentKind === 'reinforce') {
    return 'reinforce'
  }

  return kind
}

export function activeSlots({ kind, slots, equipment }: CalculatorState) {
  const targets: TargetSlot[] = equipment
    ? equipment.map((item) => {
        const upgrade = targetKind(item, kind)
        const gear = item.id === 'WEAPON' ? 'weapon' : 'other'

        return {
          kind: upgrade,
          gear,
          current: item.current,
          target: item[upgrade]
        }
      })
    : [{ ...slots[kind], kind }]

  return targets.filter((slot) => slot.current < slot.target)
}
