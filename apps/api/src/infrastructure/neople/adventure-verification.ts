import { type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import type { FetchVerificationEquipment } from '#application/adventure-verification/ports.js'
import {
  AdventureVerificationFailure,
  readWornEquipment,
  verificationEquipmentSchema
} from '#domain/adventure-verification/index.js'

export function createNeopleVerificationEquipment(
  neople: Pick<NeopleClient, 'character'>
): FetchVerificationEquipment {
  return async (identity, signal) => {
    try {
      signal.throwIfAborted()
      const response = await neople.character(identity, 'equipment', signal)
      const profile = verificationEquipmentSchema.parse(response)
      if (profile.characterId !== identity.characterId || profile.serverId !== identity.serverId) {
        throw new AdventureVerificationFailure('equipmentUnavailable')
      }
      const { equipment: rows, ...character } = profile
      const equipment = readWornEquipment(rows)
      if (equipment === null) {
        throw new AdventureVerificationFailure('equipmentUnavailable')
      }

      return { ...character, equipment }
    } catch (error) {
      if (error instanceof NeopleRequestFailure && error.characterNotFound) {
        return null
      }

      throw new AdventureVerificationFailure('equipmentUnavailable')
    }
  }
}
