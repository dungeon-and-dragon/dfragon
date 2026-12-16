import {
  type DatabaseClient,
  readCharactersTimelineEvents,
  readCharactersTimelineItemCounts,
  readCharactersTimelineItems,
  readItemDictionary,
  readSeasonBackfillStates,
  readSeasons
} from '@dfragon/database'
import type { AdventureRecapRead } from '#application/adventure-guild/repository.js'
import {
  RECAP_SEASON_IDS,
  emptyRecapSummary,
  findActivitySeason,
  toActivitySeasons,
  toRecapSeasonCoverage,
  toRecapSummary
} from '#domain/adventure-guild/index.js'
import {
  ACQUISITION_CODES,
  CLEAR_CODES
} from '@dfragon/server-core/domain/character-timeline/index.js'
import { startOfMinute } from 'date-fns'
import { parseTimelineClearRow } from './timeline-rows.js'

export async function readAdventureRecap(
  client: DatabaseClient,
  adventureName: string,
  now: Date
): Promise<AdventureRecapRead> {
  const characters = await client.character.findMany({
    where: { adventure: { name: adventureName } },
    select: { serverId: true, characterId: true, characterName: true, fame: true }
  })
  if (characters.length === 0) {
    return { characters, summary: emptyRecapSummary(), backfills: new Map() }
  }

  const startedSeasons = toActivitySeasons(await readSeasons(client), now)
  const seasons = RECAP_SEASON_IDS.flatMap((id) => findActivitySeason(startedSeasons, id) ?? [])
  const firstSeason = seasons[0]
  const lastSeason = seasons.at(-1)
  if (firstSeason === undefined || lastSeason === undefined) {
    const summary = toRecapSummary(characters, [], {
      clears: [],
      items: [],
      counts: [],
      itemDictionary: new Map()
    })

    return { characters, summary, backfills: new Map() }
  }

  const timelineNow = startOfMinute(now)
  const syncStates = await client.timelineSyncState.findMany({
    where: { OR: characters.map(({ serverId, characterId }) => ({ serverId, characterId })) },
    select: { serverId: true, characterId: true, syncedFrom: true, syncedUntil: true }
  })
  // 완료 위치를 읽은 뒤 기록을 읽어 동기화와 백필이 막 저장한 구간도 함께 응답한다.
  const coverage = await Promise.all(
    seasons.map(async ({ id, startsAt, endsAt }) => {
      const span = { startsAt, nextStartsAt: endsAt ?? undefined }
      const states = await readSeasonBackfillStates(client, characters, id)
      const progress = toRecapSeasonCoverage(span, characters, syncStates, states, timelineNow)

      return [id, progress] as const
    })
  )
  const backfills = new Map(coverage)
  const since = firstSeason.startsAt
  const until = lastSeason.endsAt ?? now
  const [events, items, counts] = await Promise.all([
    readCharactersTimelineEvents(client, characters, CLEAR_CODES, since, until),
    readCharactersTimelineItems(client, characters, ACQUISITION_CODES, since, until),
    readCharactersTimelineItemCounts(client, characters, since, until)
  ])
  const itemIds = items.flatMap(({ itemId }) => (itemId !== null ? [itemId] : []))
  const entries = await readItemDictionary(client, itemIds)
  const itemDictionary = new Map(entries.map((entry) => [entry.itemId, entry]))
  const clears = events.flatMap((event) =>
    parseTimelineClearRow(event).map((clear) => ({
      ...clear,
      serverId: event.serverId,
      characterId: event.characterId
    }))
  )
  const summary = toRecapSummary(characters, seasons, { clears, items, counts, itemDictionary })

  return { characters, summary, backfills }
}
