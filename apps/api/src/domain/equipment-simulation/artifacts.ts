import {
  ARTIFACT_SLOT_COLORS,
  type ArtifactSlotColor,
  type SimulatorCatalogItemInput
} from '@dfragon/lib/simulator-catalog'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import { records } from './applied-simulation.js'
import type { SimulatorCatalogChanges } from './catalog-changes.js'
import { catalogOption, readyCatalogItem } from './catalog-options.js'
import { EquipmentSimulationFailure } from './failure.js'

export function editArtifacts(
  creature: unknown,
  addingCreature: boolean,
  changes: SimulatorCatalogChanges['artifacts'],
  catalog: readonly SimulatorCatalogItemInput[]
) {
  const worn = isRecord(creature) ? records(creature.artifact) : []
  let artifacts = worn
  const pending: ArtifactSlotColor[] = []
  const itemIds: string[] = []

  for (const slotColor of ARTIFACT_SLOT_COLORS) {
    const selection = changes?.[slotColor]
    if (selection === undefined) {
      continue
    }

    const original = worn.find((item) => item.slotColor === slotColor)
    if (selection === null && original === undefined) {
      continue
    }

    let replacement: CharacterPayload | null = null
    if (selection !== null) {
      const entry = catalogOption(
        catalog,
        selection,
        'artifact',
        (scope) => scope.slotColor === slotColor
      )
      if (entry.status === 'pending') {
        pending.push(slotColor)
        continue
      }

      if (!isRecord(creature) && !addingCreature) {
        throw new EquipmentSimulationFailure('request')
      }

      const item = readyCatalogItem(entry)
      if (original?.itemId === item.itemId) {
        continue
      }

      replacement = { slotColor, ...item }
      itemIds.push(item.itemId)
    }

    if (typeof original?.itemId === 'string') {
      itemIds.push(original.itemId)
    }

    const index = artifacts.findIndex((item) => item.slotColor === slotColor)
    if (replacement === null) {
      artifacts = artifacts.filter((item) => item.slotColor !== slotColor)
    } else {
      artifacts = index === -1 ? [...artifacts, replacement] : artifacts.with(index, replacement)
    }
  }

  const changed = artifacts !== worn ? artifacts : null

  return { artifacts: changed, pending, itemIds }
}
