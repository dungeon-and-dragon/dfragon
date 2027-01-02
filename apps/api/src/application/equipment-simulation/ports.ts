import type { SimulatorCatalogItemInput } from '@dfragon/lib/simulator-catalog'
import type { CatalogDetail } from '@dfragon/server-core/domain/character-catalog/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type {
  LabEnchantSlots,
  LabSlotItemGroups,
  SectionSnapshot
} from '#domain/equipment-simulation/index.js'

export type LoadCharacterScoreSource = (
  identity: CharacterIdentity,
  signal: AbortSignal
) => Promise<CharacterScoreSource>

export type OrbScoreSource =
  | CharacterScoreSource
  | (Pick<CharacterScoreSource, 'payloads' | 'role' | 'fetchedAt'> & {
      loadItems: () => Promise<CharacterScoreSource['items']>
    })

export type LoadStoredCharacterScoreSource = (
  identity: CharacterIdentity,
  refresh: boolean,
  signal: AbortSignal
) => Promise<OrbScoreSource | null>

export type LoadItemDetails = (
  itemIds: string[],
  signal: AbortSignal
) => Promise<ReadonlyMap<string, CatalogDetail>>

export type LoadEnchantOptions = (signal: AbortSignal) => Promise<LabEnchantSlots>

export type LoadSlotItemOptions = () => Promise<LabSlotItemGroups>

export type LoadSimulatorCatalog = () => Promise<readonly SimulatorCatalogItemInput[]>

/** 저장한 캐릭터 섹션 이력을 시각 순서로 읽는다. */
export type LoadSectionHistory = (
  identity: CharacterIdentity,
  sections: readonly string[]
) => Promise<readonly SectionSnapshot[]>
