import { HttpResponse, http } from 'msw'
import type { ItemStats, SetStats } from '#entities/ranking'
import { archiveSnapshotDateOf, archiveStatsResponses } from './archive-stats.handlers'
import { emptyItemStats, emptySetStats } from './equipment-patch.fixture'

export const ARCHIVED_ITEM_SNAPSHOT_URL = /\/closed\/[^/]+\/[^/.]+\.[^.]+\.[^.]+\.items\.v1\.json$/
export const ARCHIVED_SET_SNAPSHOT_URL = /\/closed\/[^/]+\/[^/.]+\.[^.]+\.[^.]+\.sets\.v1\.json$/

export const archivedItemSnapshotHandlers = archiveStatsResponses<ItemStats>(
  ARCHIVED_ITEM_SNAPSHOT_URL
)

type ByDate<Stats> = Readonly<Record<string, Stats>>

export function equipmentPatchHandlers(
  itemsByDate: ByDate<ItemStats>,
  setsByDate: ByDate<SetStats>
) {
  return [
    http.get(ARCHIVED_ITEM_SNAPSHOT_URL, ({ request }) => {
      const date = archiveSnapshotDateOf(request)

      return HttpResponse.json(itemsByDate[date] ?? emptyItemStats)
    }),
    http.get(ARCHIVED_SET_SNAPSHOT_URL, ({ request }) => {
      const date = archiveSnapshotDateOf(request)

      return HttpResponse.json(setsByDate[date] ?? emptySetStats)
    })
  ]
}
