import type { AvatarEmblemItem } from '@dfragon/lib/avatar-presets'
import {
  matchesSimulatorCatalogJob,
  type SimulatorCatalogItemInput,
  type SimulatorCatalogJobScope,
  type SimulatorCatalogKind,
  type SimulatorCatalogScopeInput
} from '@dfragon/lib/simulator-catalog'
import { EquipmentSimulationFailure } from './failure.js'

export function catalogOption(
  entries: readonly SimulatorCatalogItemInput[],
  id: string,
  kind: SimulatorCatalogKind,
  matchesScope: (scope: SimulatorCatalogScopeInput) => boolean,
  job?: SimulatorCatalogJobScope
): SimulatorCatalogItemInput {
  const entry = entries.find(
    (item) =>
      item.id === id &&
      item.kind === kind &&
      (kind === 'artifact' || item.enabled) &&
      item.scopes.some(
        (scope) =>
          matchesScope(scope) && (job === undefined || matchesSimulatorCatalogJob(scope, job))
      )
  )

  if (entry === undefined) {
    throw new EquipmentSimulationFailure('request')
  }

  return entry
}

export function readyCatalogItem(entry: SimulatorCatalogItemInput): AvatarEmblemItem {
  const { status, itemId, itemName, itemRarity } = entry

  if (status !== 'ready' || itemId === null || itemName === null) {
    throw new EquipmentSimulationFailure('request')
  }

  return { itemId, itemName, itemRarity }
}
