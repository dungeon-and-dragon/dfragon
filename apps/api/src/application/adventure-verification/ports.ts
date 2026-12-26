import type {
  EquipmentObservation,
  VerificationCharacter
} from '#domain/adventure-verification/index.js'

export type FetchVerificationEquipment = (
  character: VerificationCharacter,
  signal: AbortSignal
) => Promise<EquipmentObservation | null>
