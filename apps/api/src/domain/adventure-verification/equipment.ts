import { EQUIPMENT_VARIANT_SLOTS } from '@dfragon/lib/equipment-variants'
import { z } from 'zod'

export const VERIFICATION_SLOTS = ['WEAPON', ...EQUIPMENT_VARIANT_SLOTS] as const
const normalSlotIds: ReadonlySet<string> = new Set(VERIFICATION_SLOTS)
const supplementalSlotIds: ReadonlySet<string> = new Set(['TITLE', 'SUPPORT_WEAPON'])
const requiredId = z
  .string()
  .min(1)
  .refine((value) => value === value.trim() && !value.includes('\0'))
const slotSchema = z.enum(VERIFICATION_SLOTS)
const snapshotSchema = z.record(slotSchema, requiredId)

export const verificationEquipmentSchema = z.object({
  serverId: requiredId,
  characterId: requiredId,
  characterName: requiredId,
  adventureName: requiredId,
  jobName: requiredId,
  jobGrowName: requiredId.nullish(),
  fame: z.int().nonnegative().max(2_147_483_647).nullable(),
  equipment: z.array(z.object({ slotId: requiredId, itemId: requiredId })).nullable()
})

export type EquipmentObservation = Omit<
  z.output<typeof verificationEquipmentSchema>,
  'equipment'
> & {
  readonly equipment: ReadonlyMap<string, string>
}

export function readWornEquipment(rows: z.output<typeof verificationEquipmentSchema>['equipment']) {
  const seen = new Set<string>()
  const gear = new Map<string, string>()
  for (const { slotId, itemId } of rows ?? []) {
    if (seen.has(slotId) || (!normalSlotIds.has(slotId) && !supplementalSlotIds.has(slotId))) {
      return null
    }
    seen.add(slotId)
    if (normalSlotIds.has(slotId)) {
      gear.set(slotId, itemId)
    }
  }

  return gear
}

export function completeEquipmentSnapshot(equipment: ReadonlyMap<string, string>) {
  if (
    equipment.size !== VERIFICATION_SLOTS.length ||
    !VERIFICATION_SLOTS.every((slot) => equipment.has(slot))
  ) {
    return null
  }

  return Object.fromEntries(equipment)
}

export function verificationItemId(slotId: string, storedSnapshot: unknown) {
  const slot = slotSchema.safeParse(slotId)
  const snapshot = snapshotSchema.safeParse(storedSnapshot)

  if (!slot.success || !snapshot.success) {
    return null
  }

  return snapshot.data[slot.data]
}

export function matchesEquipmentRemoval(
  equipment: ReadonlyMap<string, string>,
  slotId: string,
  storedSnapshot: unknown
): boolean {
  if (
    !normalSlotIds.has(slotId) ||
    equipment.size !== VERIFICATION_SLOTS.length - 1 ||
    equipment.has(slotId)
  ) {
    return false
  }

  const snapshot = snapshotSchema.safeParse(storedSnapshot)

  return (
    snapshot.success &&
    VERIFICATION_SLOTS.every(
      (slot) => slot === slotId || equipment.get(slot) === snapshot.data[slot]
    )
  )
}
