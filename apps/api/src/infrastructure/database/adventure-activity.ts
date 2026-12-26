import {
  type CharacterTimelineItemCountRow,
  type CharacterTimelineItemRow,
  type ContentFirstClear,
  type DatabaseTransaction,
  type ItemDictionaryEntry,
  type TimelineCharacter,
  type TimelineEventRow,
  readAdventureCharacters,
  readCharactersTimelineEvents,
  readCharactersTimelineItemCounts,
  readCharactersTimelineItems,
  readContentFirstClears,
  readItemDictionary,
  readPublicAdventureCharacterKeys,
  readSeasonBackfillStates,
  readSeasons,
  readTimelineSyncStates
} from '@dfragon/database'
import type {
  AdventureActivityRead,
  AdventureSeasonBackfillRead
} from '#application/adventure-guild/repository.js'
import {
  type ActivityDayDetail,
  type ActivityDayRange,
  type ActivityRecords as ParsedActivityRecords,
  type ActivitySeasonRange,
  type AdventureSeasonDays,
  type PublicAdventureActivity,
  type SeasonActivity,
  emptySeasonActivity,
  findActivitySeason,
  toActivityDayDetail,
  toActivitySeasons,
  toContentReleases,
  toSeasonActivity,
  toSeasonBackfillSpans,
  toSeasonDays,
  withSeasonBackfill,
  withSeasonBackfills
} from '#domain/adventure-guild/index.js'
import {
  ACQUISITION_CODES,
  CLEAR_CODES,
  ENHANCEMENT_CODES
} from '@dfragon/server-core/domain/character-timeline/index.js'
import {
  type SeasonBackfillCharacter,
  type SeasonBackfillProgress,
  type SeasonBackfillSpan,
  toSeasonBackfillJobs,
  toSeasonBackfillProgress
} from '#domain/character-timeline/index.js'
import { parseTimelineClearRow, parseTimelineEnhancementRow } from './timeline-rows.js'

export type ActivityRecords = {
  clears: readonly TimelineEventRow[]
  items: readonly CharacterTimelineItemRow[]
  counts: readonly CharacterTimelineItemCountRow[]
  itemDictionary: readonly ItemDictionaryEntry[]
}

function parseActivityRecords(records: ActivityRecords): ParsedActivityRecords {
  const clears = records.clears.flatMap(parseTimelineClearRow)
  const items = records.items.map((row) => {
    const enhancements = parseTimelineEnhancementRow(row)

    return { ...row, enhancements }
  })
  const itemDictionary = new Map(records.itemDictionary.map((entry) => [entry.itemId, entry]))

  return { clears, items, counts: records.counts, itemDictionary }
}

export function parseSeasonActivity(
  season: ActivitySeasonRange,
  records: ActivityRecords,
  firstClears: readonly ContentFirstClear[]
): SeasonActivity {
  return toSeasonActivity(season, parseActivityRecords(records), toContentReleases(firstClears))
}

export function parseActivityDayDetail(
  seasonId: number,
  day: ActivityDayRange,
  records: ActivityRecords
): ActivityDayDetail {
  return toActivityDayDetail(seasonId, day, parseActivityRecords(records))
}

export function parseSeasonDays(seasonId: number, records: ActivityRecords): ActivityDayDetail[] {
  return toSeasonDays(seasonId, parseActivityRecords(records))
}

async function readActivityRecords(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  since: Date,
  until: Date | undefined
): Promise<ActivityRecords> {
  const [clears, items, counts] = await Promise.all([
    readCharactersTimelineEvents(client, characters, CLEAR_CODES, since, until),
    readCharactersTimelineItems(
      client,
      characters,
      [...ENHANCEMENT_CODES, ...ACQUISITION_CODES],
      since,
      until
    ),
    readCharactersTimelineItemCounts(client, characters, since, until)
  ])

  const itemIds = items.flatMap(({ itemId }) => (itemId !== null ? [itemId] : []))
  const itemDictionary = await readItemDictionary(client, itemIds)

  return { clears, items, counts, itemDictionary }
}

async function readSeasonActivity(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  season: ActivitySeasonRange
): Promise<SeasonActivity> {
  const [records, firstClears] = await Promise.all([
    readActivityRecords(client, characters, season.startsAt, season.endsAt ?? undefined),
    readContentFirstClears(client)
  ])

  return parseSeasonActivity(season, records, firstClears)
}

async function readSeasonBackfillCharacters(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[]
): Promise<SeasonBackfillCharacter[]> {
  if (characters.length === 0) {
    return []
  }

  const states = await readTimelineSyncStates(client, characters)
  const syncedFrom = new Map(
    states.map((state) => [`${state.serverId}/${state.characterId}`, state.syncedFrom])
  )

  return characters.map(({ serverId, characterId }) => {
    const characterSyncedFrom = syncedFrom.get(`${serverId}/${characterId}`) ?? null

    return { serverId, characterId, syncedFrom: characterSyncedFrom }
  })
}

async function readSeasonBackfills(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  spans: ReadonlyMap<number, SeasonBackfillSpan>,
  now: Date
): Promise<Map<number, SeasonBackfillProgress>> {
  const backfillCharacters = await readSeasonBackfillCharacters(client, characters)
  const backfills = await Promise.all(
    [...spans].map(async ([seasonId, span]) => {
      const states = await readSeasonBackfillStates(client, characters, seasonId)

      return [seasonId, toSeasonBackfillProgress(span, backfillCharacters, states, now)] as const
    })
  )

  return new Map(backfills)
}

async function readActivitySeasonContext(
  client: DatabaseTransaction,
  adventureId: bigint,
  seasonId: number | undefined,
  now: Date
) {
  const startedSeasons = toActivitySeasons(await readSeasons(client), now)
  const season = findActivitySeason(startedSeasons, seasonId)
  if (season === undefined && seasonId !== undefined) {
    return undefined
  }
  const characters = await readAdventureCharacters(client, adventureId)
  const backfills = await readSeasonBackfills(
    client,
    characters,
    toSeasonBackfillSpans(startedSeasons),
    now
  )
  const seasons = withSeasonBackfills(startedSeasons, backfills)

  return { characters, seasons, season }
}

export async function readAdventureActivity(
  client: DatabaseTransaction,
  adventureId: bigint,
  seasonId: number | undefined,
  now: Date
): Promise<AdventureActivityRead | undefined> {
  const context = await readActivitySeasonContext(client, adventureId, seasonId, now)
  if (context === undefined) {
    return undefined
  }
  const { characters, seasons, season } = context
  if (season === undefined) {
    const activity = emptySeasonActivity()

    return { characters, activity: { seasons, season: null, ...activity } }
  }
  const activity = await readSeasonActivity(client, characters, season)

  return { characters, activity: { seasons, season, ...activity } }
}

export async function readPublicAdventureActivity(
  client: DatabaseTransaction,
  adventureId: bigint,
  seasonId: number | undefined,
  now: Date
): Promise<PublicAdventureActivity | null | undefined> {
  const characters = await readPublicAdventureCharacterKeys(client, adventureId)
  if (characters === null) {
    return null
  }
  const seasons = toActivitySeasons(await readSeasons(client), now)
  const season = findActivitySeason(seasons, seasonId)
  if (season === undefined && seasonId !== undefined) {
    return undefined
  }
  const activity =
    season !== undefined && characters.length > 0
      ? await readSeasonActivity(client, characters, season)
      : emptySeasonActivity()
  const selectedSeason = season ?? null

  return { seasons, season: selectedSeason, ...activity }
}

export async function readAdventureSeasonDays(
  client: DatabaseTransaction,
  adventureId: bigint,
  seasonId: number,
  now: Date
): Promise<AdventureSeasonDays | undefined> {
  const context = await readActivitySeasonContext(client, adventureId, seasonId, now)
  if (context === undefined || context.season === undefined) {
    return undefined
  }
  const { characters, season } = context
  const records = await readActivityRecords(
    client,
    characters,
    season.startsAt,
    season.endsAt ?? now
  )
  const days = parseSeasonDays(season.id, records)

  return { season: season.id, days }
}

export async function readAdventureSeasonBackfill(
  client: DatabaseTransaction,
  adventureId: bigint,
  seasonId: number,
  now: Date
): Promise<AdventureSeasonBackfillRead | undefined> {
  const seasons = toActivitySeasons(await readSeasons(client), now)
  const span = toSeasonBackfillSpans(seasons).get(seasonId)
  const season = seasons.find(({ id }) => id === seasonId)

  if (span === undefined || season === undefined) {
    return undefined
  }

  const characters = await readAdventureCharacters(client, adventureId)
  const backfillCharacters = await readSeasonBackfillCharacters(client, characters)
  const states = await readSeasonBackfillStates(client, characters, seasonId)
  const backfill = toSeasonBackfillProgress(span, backfillCharacters, states, now)
  const jobs = toSeasonBackfillJobs(backfillCharacters, seasonId, span, states, now)
  const backfilledSeason = withSeasonBackfill(season, backfill)

  return { characters, season: backfilledSeason, jobs }
}
