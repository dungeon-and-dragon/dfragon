import type {
  ParseCharacterBasic,
  ParseCharacterSets
} from '@dfragon/server-core/application/character-basic/ports.js'
import type {
  CharacterIdentity,
  CharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'

export type EquipmentSection = 'equipment' | 'avatar' | 'creature' | 'oath'

export type EquipmentPayloads = Pick<CharacterPayloads, 'basic' | EquipmentSection>

export type FetchedEquipment =
  | { status: 'fetched'; payloads: EquipmentPayloads; fetchedAt: Date }
  | { status: 'skipped' }
  | { status: 'unavailable' }

export type FetchEquipment = (
  character: CharacterIdentity,
  now: () => Date
) => Promise<FetchedEquipment>

export type EquipmentRefetchPorts = {
  fetchEquipment: FetchEquipment
  readConcurrency: () => number
  isKeyUnavailable?: () => boolean
  parseBasic: ParseCharacterBasic
  parseSets: ParseCharacterSets
  now: () => Date
  pause: (ms: number) => Promise<void>
  report: (code: string, details: Readonly<Record<string, string | number>>) => void
}
