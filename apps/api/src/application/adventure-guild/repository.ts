import type { RankedStoredCharacter, StoredGuild, TimelineCharacter } from '@dfragon/database'
import type {
  AdventureActivityOf,
  AdventureEquipment,
  RecapSummary,
  AdventureSeasonDays,
  AdventureTimelinePage,
  AdventureTimelineQuery,
  AdventureWeeklyClears,
  StoredActivitySeason
} from '#domain/adventure-guild/index.js'
import type { SeasonBackfillProgress } from '#domain/character-timeline/index.js'
import type { SeasonBackfillJob } from '@dfragon/server-core/domain/character-timeline/index.js'

export type AdventureActivityRead = {
  characters: TimelineCharacter[]
  activity: AdventureActivityOf<StoredActivitySeason>
}

export type AdventureRecapRead = {
  characters: readonly TimelineCharacter[]
  summary: RecapSummary
  backfills: ReadonlyMap<number, SeasonBackfillProgress>
}

export type AdventureSeasonBackfillRead = {
  characters: TimelineCharacter[]
  season: StoredActivitySeason
  jobs: SeasonBackfillJob[]
}

export type AdventureTimelineRead = {
  characters: TimelineCharacter[]
  page: AdventureTimelinePage
}

export interface AdventureGuildRepository {
  readAdventureCharacters(adventureName: string): Promise<RankedStoredCharacter[]>
  readGuild(guildId: string): Promise<StoredGuild>
  readAdventureWeeklyClears(adventureName: string): Promise<AdventureWeeklyClears>
  readAdventureEquipment(adventureName: string): Promise<AdventureEquipment>
  readAdventureTimeline(
    adventureName: string,
    query: AdventureTimelineQuery
  ): Promise<AdventureTimelineRead>
  readAdventureActivity(
    adventureName: string,
    seasonId: number | undefined
  ): Promise<AdventureActivityRead | undefined>
  readAdventureRecap(adventureName: string): Promise<AdventureRecapRead>
  readAdventureSeasonDays(
    adventureName: string,
    seasonId: number
  ): Promise<AdventureSeasonDays | undefined>
  readAdventureSeasonBackfill(
    adventureName: string,
    seasonId: number
  ): Promise<AdventureSeasonBackfillRead | undefined>
}
