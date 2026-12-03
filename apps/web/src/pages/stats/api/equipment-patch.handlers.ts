import { HttpResponse, http } from 'msw'
import type { ItemStats, SetStats } from '#entities/ranking'
import { ITEM_STATS_URL } from '#entities/ranking/api/item-stats.handlers'
import { SET_STATS_URL } from '#entities/ranking/api/set-stats.handlers'
import { emptyItemStats, emptySetStats } from './equipment-patch.fixture'

type ByDate<Stats> = Readonly<Record<string, Stats>>

function snapshotDateOf(request: Request): string {
  const date = new URL(request.url).searchParams.get('snapshotDate')

  if (date === null) {
    return ''
  }

  return date
}

// API는 저장분이 없는 날짜에 표본이 빈 응답을 돌려준다.
export function equipmentPatchHandlers(
  itemsByDate: ByDate<ItemStats>,
  setsByDate: ByDate<SetStats>
) {
  return [
    http.get(ITEM_STATS_URL, ({ request }) => {
      const date = snapshotDateOf(request)

      return HttpResponse.json(itemsByDate[date] ?? emptyItemStats)
    }),
    http.get(SET_STATS_URL, ({ request }) => {
      const date = snapshotDateOf(request)

      return HttpResponse.json(setsByDate[date] ?? emptySetStats)
    })
  ]
}
