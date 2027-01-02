import { useCallback, useState } from 'react'
import {
  characterKey,
  type CharacterVisibility,
  type VisibilityChange
} from './api/owned-management'
import type { AdventureGroup, OwnedAdventureActions } from './api/useOwnedManagement'
import { requiresVerification } from './owned-roster'

export function rosterRowKey(row: Omit<VisibilityChange, 'visibility'>): string {
  return `${row.adventureId}/${characterKey(row)}`
}

export function useVisibilityDraft(
  groups: readonly AdventureGroup[],
  actions: OwnedAdventureActions,
  listUnavailable: boolean
) {
  const [draft, setDraft] = useState(() => new Map<string, VisibilityChange>())
  const pending = actions.pending
  const changes = new Map<string, VisibilityChange>()
  const byAdventure = new Map(groups.map((group) => [group.adventure.adventureId, group]))
  let unavailable = listUnavailable

  for (const [key, change] of draft) {
    const group = byAdventure.get(change.adventureId)
    if (!group || requiresVerification(group)) {
      continue
    }

    if (!group.roster) {
      unavailable = true
      changes.set(key, change)
      continue
    }

    const character = group.roster.characters.find(
      (row) => characterKey(row) === characterKey(change)
    )
    if (character && character.visibility !== change.visibility) {
      changes.set(key, change)
    }
  }

  if (changes.size !== draft.size) {
    setDraft(changes)
  }

  const current = useCallback(
    (row: VisibilityChange): CharacterVisibility =>
      draft.get(rosterRowKey(row))?.visibility ?? row.visibility,
    [draft]
  )

  const change = useCallback(
    (rows: readonly VisibilityChange[], visibility: CharacterVisibility): void => {
      setDraft((previous) => {
        const next = new Map(previous)

        for (const row of rows) {
          const key = rosterRowKey(row)

          if (row.visibility === visibility) {
            next.delete(key)
          } else {
            const { adventureId, serverId, characterId } = row
            next.set(key, { adventureId, serverId, characterId, visibility })
          }
        }

        return next
      })
    },
    []
  )

  function cancel(): void {
    setDraft(new Map())
  }

  async function save(): Promise<boolean> {
    if (!unavailable && changes.size > 0 && (await actions.saveVisibility([...changes.values()]))) {
      cancel()

      return true
    }

    return false
  }

  const count = changes.size

  return { current, change, count, cancel, save, pending, unavailable }
}

export type VisibilityDraft = ReturnType<typeof useVisibilityDraft>
