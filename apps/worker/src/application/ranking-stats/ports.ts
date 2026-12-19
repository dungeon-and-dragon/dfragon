import type { ParseCharacterSets } from '@dfragon/server-core/application/character-basic/ports.js'

export type EquipmentAdoptionSnapshotPorts = {
  parseSets: ParseCharacterSets
  now: () => Date
}
