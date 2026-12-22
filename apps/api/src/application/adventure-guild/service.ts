import type { RankedStoredCharacter, StoredGuild } from '@dfragon/database'
import {
  type ActivitySeason,
  type AdventureActivity,
  type AdventureSeasonDays,
  type AdventureTimelinePage,
  type AdventureTimelineQuery,
  type AdventureWeeklyClears,
  type EquipmentQuery,
  type SelectedAdventureEquipment,
  type StoredActivitySeason,
  emptySeasonActivity,
  selectAdventureEquipment
} from '#domain/adventure-guild/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import type { RequestTimelineSync } from '#application/character-timeline/index.js'
import type { SeasonBackfillRequests } from './ports.js'
import type { AdventureGuildRepository } from './repository.js'

export class AdventureGuildService {
  constructor(
    private readonly repository: AdventureGuildRepository,
    private readonly requestTimelineSync: RequestTimelineSync | undefined,
    private readonly seasonBackfill: SeasonBackfillRequests
  ) {}

  adventure(adventureName: string): Promise<RankedStoredCharacter[]> {
    return this.repository.readAdventureCharacters(adventureName)
  }

  async refreshAdventure(adventureName: string): Promise<void> {
    if (this.requestTimelineSync === undefined) {
      return
    }
    const characters = await this.repository.readAdventureCharacters(adventureName)

    await this.requestTimelineSync(
      characters.map(({ serverId, characterId }) => ({ serverId, characterId }))
    )
  }

  async adventureRefreshPending(adventureName: string): Promise<boolean> {
    if (this.requestTimelineSync === undefined) {
      return false
    }

    return this.repository.hasAdventureTimelineSyncRequests(adventureName)
  }

  guild(guildId: string): Promise<StoredGuild> {
    return this.repository.readGuild(guildId)
  }

  adventureWeekly(adventureName: string): Promise<AdventureWeeklyClears> {
    return this.repository.readAdventureWeeklyClears(adventureName)
  }

  async adventureEquipment(
    adventureName: string,
    query: EquipmentQuery
  ): Promise<SelectedAdventureEquipment> {
    const equipment = await this.repository.readAdventureEquipment(adventureName)

    return selectAdventureEquipment(equipment, query)
  }

  async adventureTimeline(
    adventureName: string,
    query: AdventureTimelineQuery
  ): Promise<AdventureTimelinePage> {
    const { page } = await this.repository.readAdventureTimeline(adventureName, query)

    return page
  }

  async adventureActivity(
    adventureName: string,
    seasonId: number | undefined
  ): Promise<AdventureActivity> {
    const read = await this.repository.readAdventureActivity(adventureName, seasonId)

    if (read === undefined) {
      throw new CharacterDetailFailure('query')
    }

    const running = await this.seasonBackfill.readSeasonBackfillRunning(read.characters)
    const seasons = read.activity.seasons.map((season) => withRunning(season, running))

    return { ...read.activity, seasons }
  }

  async adventureSeasonDays(adventureName: string, seasonId: number): Promise<AdventureSeasonDays> {
    const days = await this.repository.readAdventureSeasonDays(adventureName, seasonId)

    if (days === undefined) {
      throw new CharacterDetailFailure('query')
    }

    return days
  }

  // 받기는 기다리지 않고, 요청 행을 넣은 직후의 진행률과 받는 중 여부를 준다.
  async adventureSeasonBackfill(adventureName: string, seasonId: number): Promise<ActivitySeason> {
    const read = await this.repository.readAdventureSeasonBackfill(adventureName, seasonId)

    if (read === undefined) {
      throw new CharacterDetailFailure('query')
    }

    const running = await this.seasonBackfill.readSeasonBackfillRunning(read.characters)
    if (running.has(seasonId) || read.jobs.length === 0) {
      return withRunning(read.season, running)
    }

    await this.seasonBackfill.requestSeasonBackfill(read.jobs)
    const started = await this.seasonBackfill.readSeasonBackfillRunning(read.characters)

    return withRunning(read.season, started)
  }
}

// 받는 중인지는 요청 행으로 알아, DB에서 읽은 진행률에 여기서 붙인다.
function withRunning(
  { backfill, ...season }: StoredActivitySeason,
  runningSeasons: ReadonlySet<number>
): ActivitySeason {
  if (backfill === undefined) {
    return season
  }

  const running = runningSeasons.has(season.id)

  return { ...season, backfill: { ...backfill, running } }
}

export const noSeasonBackfill: SeasonBackfillRequests = {
  requestSeasonBackfill: async () => undefined,
  readSeasonBackfillRunning: async () => new Set()
}

export const emptyAdventureGuildRepository: AdventureGuildRepository = {
  readAdventureCharacters: async () => [],
  hasAdventureTimelineSyncRequests: async () => false,
  readGuild: async () => ({ guildName: null, members: [] }),
  readAdventureWeeklyClears: async () => ({ clearNames: [], characters: [] }),
  readAdventureEquipment: async () => ({ sets: [], servers: [] }),
  readAdventureTimeline: async () => ({ characters: [], page: { items: [], nextCursor: null } }),
  readAdventureActivity: async (_adventureName, seasonId) => {
    if (seasonId !== undefined) {
      return undefined
    }

    const activity = emptySeasonActivity()

    return { characters: [], activity: { seasons: [], season: null, ...activity } }
  },
  readAdventureSeasonDays: async () => undefined,
  readAdventureSeasonBackfill: async () => undefined
}
