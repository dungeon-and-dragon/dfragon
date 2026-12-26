import { EQUIPMENT_VARIANT_SLOTS } from '@dfragon/lib/equipment-variants'
import { z } from 'zod'

const VERIFICATION_SLOTS = ['WEAPON', ...EQUIPMENT_VARIANT_SLOTS] as const
const normalSlotIds: ReadonlySet<string> = new Set(VERIFICATION_SLOTS)
const supplementalSlotIds: ReadonlySet<string> = new Set(['TITLE', 'SUPPORT_WEAPON'])
const requiredId = z
  .string()
  .min(1)
  .refine((value) => value === value.trim() && !value.includes('\0'))
const slotSchema = z.enum(VERIFICATION_SLOTS)
const OWNER_CHECK_ON_CONFIRM = 'on-confirm'
const snapshotSchema = z.partialRecord(z.enum([...VERIFICATION_SLOTS, 'ownerCheck']), requiredId)

export type VerificationSnapshot = Readonly<
  Partial<Record<(typeof VERIFICATION_SLOTS)[number], string>>
> & {
  readonly ownerCheck?: typeof OWNER_CHECK_ON_CONFIRM
}

export const verificationEquipmentSchema = z.object({
  serverId: requiredId,
  characterId: requiredId,
  characterName: requiredId,
  adventureName: requiredId,
  jobName: requiredId,
  jobGrowName: requiredId.nullish(),
  fame: z.int().nonnegative().max(2_147_483_647).nullable(),
  equipment: z.array(z.object({ slotId: requiredId, itemId: requiredId }))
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
  for (const { slotId, itemId } of rows) {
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

export function readStoredEquipment(value: unknown) {
  const rows = verificationEquipmentSchema.shape.equipment.safeParse(value)

  if (!rows.success) {
    return null
  }

  return readWornEquipment(rows.data)
}

export function createVerificationSnapshot(
  equipment: ReadonlyMap<string, string>,
  needsOwnerCheck: boolean
): VerificationSnapshot {
  const slots = Object.fromEntries(equipment)

  if (needsOwnerCheck) {
    // 구버전은 발급 때만 기존 소유자를 확인한다. 롤백해도 별도 확인이 남은 요청은 알 수 없는 키로 거절하게 한다.
    return { ...slots, ownerCheck: OWNER_CHECK_ON_CONFIRM }
  }

  return slots
}

function readSnapshot(slotId: string, storedSnapshot: unknown) {
  const slot = slotSchema.safeParse(slotId)
  const snapshot = snapshotSchema.safeParse(storedSnapshot)

  if (!slot.success || !snapshot.success) {
    return null
  }

  const { ownerCheck, ...equipment } = snapshot.data

  if (ownerCheck !== undefined && ownerCheck !== OWNER_CHECK_ON_CONFIRM) {
    return null
  }

  const itemId = equipment[slot.data]

  if (itemId === undefined) {
    return null
  }

  return { itemId, equipment }
}

export function verificationItemId(slotId: string, storedSnapshot: unknown) {
  const snapshot = readSnapshot(slotId, storedSnapshot)

  if (snapshot === null) {
    return null
  }

  return snapshot.itemId
}

export function matchesEquipmentRemoval(
  equipment: ReadonlyMap<string, string>,
  slotId: string,
  storedSnapshot: unknown
): boolean {
  const snapshot = readSnapshot(slotId, storedSnapshot)

  if (snapshot === null || equipment.has(slotId)) {
    return false
  }

  const original = Object.entries(snapshot.equipment)

  return (
    equipment.size === original.length - 1 &&
    original.every(([slot, itemId]) => slot === slotId || equipment.get(slot) === itemId)
  )
}
