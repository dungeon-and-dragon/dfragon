import { type EpicSoulSlot, recoverEpicSouls } from '@dfragon/lib/epic-soul-recovery'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import { z } from 'zod'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'

const equipmentListSchema = z.array(z.unknown()).nullable()

export interface WornEpicSoulSlot {
  readonly slotId: EpicSoulSlot
  readonly itemId: string
  readonly itemName: string
  readonly itemRarity: string
  readonly tune: number
  readonly souls: number
}

export interface WornEpicSouls {
  readonly total: number
  readonly slots: readonly WornEpicSoulSlot[]
}

export function hasValidEquipmentList({ equipment }: CharacterPayload): boolean {
  return equipmentListSchema.safeParse(equipment).success
}

function equippedItems(equipment: CharacterPayload): CharacterPayload[] {
  if (!Array.isArray(equipment.equipment)) {
    return []
  }

  return equipment.equipment.filter(isRecord)
}

function tuneLevelOf(item: CharacterPayload): number {
  const [first] = Array.isArray(item.tune) ? item.tune : []

  if (isRecord(first) && typeof first.level === 'number') {
    return first.level
  }

  return 0
}

function stringOf(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }

  return value
}

export function wornEpicSouls(equipment: CharacterPayload): WornEpicSouls {
  const items = new Map<string, CharacterPayload>()
  const worn = equippedItems(equipment).flatMap((item) => {
    const { slotId, itemId } = item

    if (typeof slotId !== 'string' || typeof itemId !== 'string') {
      return []
    }

    items.set(slotId, item)

    return [{ slotId, itemId, tune: tuneLevelOf(item) }]
  })
  const recovery = recoverEpicSouls(worn)
  const slots = recovery.slots.map(({ slotId, itemId, tune, souls }) => {
    const item = items.get(slotId)

    return {
      slotId,
      itemId,
      itemName: stringOf(item?.itemName),
      itemRarity: stringOf(item?.itemRarity),
      tune,
      souls
    }
  })

  return { total: recovery.total, slots }
}
