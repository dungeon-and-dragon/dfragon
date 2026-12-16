import type { SeasonBackfillState, TimelineCharacter } from '@dfragon/database'
import {
  type SeasonBackfillProgress,
  type SeasonBackfillSpan,
  toSeasonBackfillProgress
} from '#domain/character-timeline/index.js'
import { toSeasonBackfillRange } from '@dfragon/server-core/domain/character-timeline/index.js'

type RecapSyncState = TimelineCharacter & { syncedFrom: Date | null; syncedUntil: Date | null }

export type RecapSeasonCoverage = SeasonBackfillProgress & { covered: boolean }

function characterKey({ serverId, characterId }: TimelineCharacter): string {
  return `${serverId}/${characterId}`
}

export function toRecapSeasonCoverage(
  span: SeasonBackfillSpan,
  characters: readonly TimelineCharacter[],
  syncStates: readonly RecapSyncState[],
  backfillStates: readonly SeasonBackfillState[],
  now: Date
): RecapSeasonCoverage {
  const syncOf = new Map(syncStates.map((state) => [characterKey(state), state]))
  const backfillOf = new Map(backfillStates.map((state) => [characterKey(state), state]))
  const backfillCharacters = characters.map((character) => ({
    ...character,
    syncedFrom: syncOf.get(characterKey(character))?.syncedFrom ?? null
  }))
  const progress = toSeasonBackfillProgress(span, backfillCharacters, backfillStates, now)
  const { start, end } = toSeasonBackfillRange(span.startsAt, span.nextStartsAt ?? now)
  const requiredSyncUntil = span.nextStartsAt === undefined ? start : end
  const covered =
    characters.length > 0 &&
    characters.every((character) => {
      const key = characterKey(character)
      const backfilledUntil = backfillOf.get(key)?.backfilledUntil
      if (backfilledUntil !== undefined && backfilledUntil >= end && end >= start) {
        return true
      }

      const sync = syncOf.get(key)
      if (
        sync?.syncedFrom == null ||
        sync.syncedUntil == null ||
        sync.syncedUntil < requiredSyncUntil
      ) {
        return false
      }

      const beforeSync = toSeasonBackfillRange(span.startsAt, sync.syncedFrom)

      return (
        sync.syncedFrom <= start ||
        (backfilledUntil !== undefined && backfilledUntil >= beforeSync.end)
      )
    })

  return { ...progress, covered }
}
