import {
  type DatabaseTransaction,
  type RankedStoredCharacter,
  type StoredGuild,
  hasAdventureTimelineSyncRequests,
  readAdventureSetCharacters,
  readGuild
} from '@dfragon/database'
import type {
  AdventureActivityRead,
  AdventureGuildRepository,
  AdventureSeasonBackfillRead,
  AdventureTimelineRead
} from '#application/adventure-guild/repository.js'
import type {
  AdventureEquipment,
  AdventureSeasonDays,
  AdventureTimelineQuery,
  AdventureWeeklyClears
} from '#domain/adventure-guild/index.js'
import {
  readAdventureActivity,
  readAdventureSeasonBackfill,
  readAdventureSeasonDays
} from './adventure-activity.js'
import { readAdventureEquipment } from './adventure-equipment.js'
import { readAdventureTimeline } from './adventure-timeline.js'
import { readAdventureWeeklyClears } from './adventure-weekly.js'

export class DatabaseAdventureGuildRepository implements AdventureGuildRepository {
  constructor(private readonly client: DatabaseTransaction) {}

  readAdventureCharacters(adventureId: bigint): Promise<RankedStoredCharacter[]> {
    return readAdventureSetCharacters(this.client, adventureId)
  }

  hasAdventureTimelineSyncRequests(adventureId: bigint): Promise<boolean> {
    return hasAdventureTimelineSyncRequests(this.client, adventureId)
  }

  readGuild(guildId: string): Promise<StoredGuild> {
    return readGuild(this.client, guildId)
  }

  readAdventureWeeklyClears(
    adventureId: bigint,
    accountId: bigint
  ): Promise<AdventureWeeklyClears> {
    return readAdventureWeeklyClears(this.client, adventureId, accountId, new Date())
  }

  readAdventureEquipment(adventureId: bigint): Promise<AdventureEquipment> {
    return readAdventureEquipment(this.client, adventureId, new Date())
  }

  readAdventureTimeline(
    adventureId: bigint,
    query: AdventureTimelineQuery
  ): Promise<AdventureTimelineRead> {
    return readAdventureTimeline(this.client, adventureId, query)
  }

  readAdventureActivity(
    adventureId: bigint,
    seasonId: number | undefined
  ): Promise<AdventureActivityRead | undefined> {
    return readAdventureActivity(this.client, adventureId, seasonId, new Date())
  }

  readAdventureSeasonDays(
    adventureId: bigint,
    seasonId: number
  ): Promise<AdventureSeasonDays | undefined> {
    return readAdventureSeasonDays(this.client, adventureId, seasonId, new Date())
  }

  readAdventureSeasonBackfill(
    adventureId: bigint,
    seasonId: number
  ): Promise<AdventureSeasonBackfillRead | undefined> {
    return readAdventureSeasonBackfill(this.client, adventureId, seasonId, new Date())
  }
}
