import {
  GEAR_TYPES,
  type Method,
  type Slot,
  UPGRADE_KINDS,
  type UpgradeKind,
  validSlot
} from './rules'

type ByLevel = Partial<Record<Method, Partial<Record<number, number>>>>
export type EventRules = { discountPercent: ByLevel; chancePoints: ByLevel }
export type Settings = {
  kind: UpgradeKind
  slots: readonly [Slot]
  preset: 'normal' | 'amplifyRush'
}

export function eventRules(settings: Settings, rush?: EventRules) {
  if (settings.kind === 'reinforce' || settings.preset === 'normal') {
    return undefined
  }

  if (!rush) {
    throw new RangeError('amplifyRush')
  }

  return rush
}

const SLOT = /^([^:]+):(\d{1,2}):(\d{1,2})$/

export function serializeSettings({ kind, slots, preset }: Settings) {
  const { gear, current, target } = slots[0]
  const slot = [gear, current, target].join(':')

  return new URLSearchParams({ kind, preset, slot }).toString()
}

function parseSlot(values: string[], fallback: Slot) {
  if (values.length !== 1) {
    return fallback
  }
  const match = SLOT.exec(values[0])
  if (!match) {
    return fallback
  }
  const gear = GEAR_TYPES.find((type) => type === match[1])
  if (!gear) {
    return fallback
  }
  const slot = { gear, current: Number(match[2]), target: Number(match[3]) }
  if (!validSlot(slot)) {
    return fallback
  }

  return slot
}

function parsePreset(value: string | null, fallback: Settings['preset']) {
  if (value === 'custom') {
    return 'normal'
  }

  if (value === 'normal' || value === 'amplifyRush') {
    return value
  }

  return fallback
}

export function parseSettings(search: string, defaults: Settings): Settings {
  const query = new URLSearchParams(search)
  const kind = query.get('kind')
  const selectedKind = UPGRADE_KINDS.find((name) => name === kind) ?? defaults.kind

  return {
    kind: selectedKind,
    slots: [parseSlot(query.getAll('slot'), defaults.slots[0])],
    preset: parsePreset(query.get('preset'), defaults.preset)
  }
}
