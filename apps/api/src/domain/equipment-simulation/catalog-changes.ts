import { AVATAR_LOOK_SLOTS } from '@dfragon/lib/avatar-look'
import { SWITCHING_EQUIPMENT_MAX } from '@dfragon/lib/buff-switching'
import {
  ARTIFACT_SLOT_COLORS,
  isPlatinumAvatarSlot,
  PLATINUM_AVATAR_SLOTS,
  simulatorCatalogOptionId,
  type ArtifactSlotColor
} from '@dfragon/lib/simulator-catalog'
import { z } from 'zod'

const optionId = simulatorCatalogOptionId.nullable()
const avatarEmblemChange = z
  .strictObject({ slotId: z.enum(AVATAR_LOOK_SLOTS), slotNo: z.int().positive(), optionId })
  .refine(({ slotId, slotNo }) => slotNo <= (isPlatinumAvatarSlot(slotId) ? 3 : 2))

export const simulatorCatalogChanges = {
  avatarEmblems: z
    .array(avatarEmblemChange)
    .refine(
      (changes) =>
        new Set(changes.map(({ slotId, slotNo }) => JSON.stringify([slotId, slotNo]))).size ===
        changes.length
    )
    .optional(),
  buffPlatinum: z.partialRecord(z.enum(PLATINUM_AVATAR_SLOTS), optionId).optional(),
  artifacts: z.partialRecord(z.enum(ARTIFACT_SLOT_COLORS), optionId).optional(),
  legendarySwitching: z.int().min(0).max(SWITCHING_EQUIPMENT_MAX).optional()
}

const catalogChanges = z.object(simulatorCatalogChanges)

export type SimulatorCatalogChanges = z.output<typeof catalogChanges>

export interface SimulationMeta {
  readonly legendarySwitching?: { count: number; status: 'pending' }
  readonly pendingArtifacts?: readonly ArtifactSlotColor[]
}
