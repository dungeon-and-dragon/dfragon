import type {
  AdventureCharacterSettingsPatch,
  AdventureCharacterVisibility,
  AdventureSettingsPatch,
  OwnedAdventure,
  PublicAdventureLink,
  RankedStoredCharacter,
  StoredGuild,
  TimelineCharacter
} from '@dfragon/database'
import type {
  AdventureActivityOf,
  AdventureEquipment,
  AdventureSeasonDays,
  AdventureTimelinePage,
  AdventureTimelineQuery,
  AdventureWeeklyClears,
  PublicAdventureActivity,
  StoredActivitySeason
} from '#domain/adventure-guild/index.js'
import type { TimelineSyncRequestRepository } from '#application/character-timeline/repository.js'
import type { SeasonBackfillJob } from '@dfragon/server-core/domain/character-timeline/index.js'

export type AdventureActivityRead = {
  characters: TimelineCharacter[]
  activity: AdventureActivityOf<StoredActivitySeason>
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
  readAdventureCharacters(adventureId: bigint): Promise<RankedStoredCharacter[]>
  hasAdventureTimelineSyncRequests(adventureId: bigint): Promise<boolean>
  readGuild(guildId: string): Promise<StoredGuild>
  readAdventureWeeklyClears(adventureId: bigint): Promise<AdventureWeeklyClears>
  readAdventureEquipment(adventureId: bigint): Promise<AdventureEquipment>
  readAdventureTimeline(
    adventureId: bigint,
    query: AdventureTimelineQuery
  ): Promise<AdventureTimelineRead>
  readAdventureActivity(
    adventureId: bigint,
    seasonId: number | undefined
  ): Promise<AdventureActivityRead | undefined>
  readAdventureSeasonDays(
    adventureId: bigint,
    seasonId: number
  ): Promise<AdventureSeasonDays | undefined>
  readAdventureSeasonBackfill(
    adventureId: bigint,
    seasonId: number
  ): Promise<AdventureSeasonBackfillRead | undefined>
}

export interface ManagedAdventureCharacter extends RankedStoredCharacter {
  readonly visibility: AdventureCharacterVisibility
  readonly visible: boolean
  readonly weekly: boolean
}

export interface OwnedAdventureScope {
  readonly adventureId: bigint
  readonly adventureName: string
  readonly repository: AdventureGuildRepository
  readonly timelineRequests?: TimelineSyncRequestRepository
  readCharacters(): Promise<{ characters: ManagedAdventureCharacter[]; customOrder: boolean }>
}

type OwnedResult<Result> =
  | { kind: 'notFound' | 'needsVerification' }
  | { kind: 'owned'; result: Result }
type WriteResult = 'saved' | 'notFound' | 'needsVerification' | 'invalidSelection'

export interface AdventureSettingsRepository {
  listOwned(accountId: bigint): Promise<OwnedAdventure[]>
  legacyCharacters(adventureName: string): Promise<RankedStoredCharacter[] | null>
  publicCharacters(adventureId: bigint): Promise<{
    adventureId: bigint
    adventureName: string
    characters: RankedStoredCharacter[]
  } | null>
  publicWeekly(
    adventureId: bigint
  ): Promise<(AdventureWeeklyClears & { adventureId: bigint; adventureName: string }) | null>
  readPublicRefreshStatus(adventureId: bigint): Promise<{
    characters: TimelineCharacter[]
    timelinePending: boolean
  }>
  requestPublicRefresh(
    adventureId: bigint,
    requestTimeline: (
      characters: readonly TimelineCharacter[],
      repository: TimelineSyncRequestRepository
    ) => Promise<void>
  ): Promise<readonly TimelineCharacter[]>
  publicActivity(
    adventureId: bigint,
    seasonId: number | undefined
  ): Promise<PublicAdventureActivity | null | undefined>
  publicLinkForCharacter(identity: {
    serverId: string
    characterId: string
  }): Promise<PublicAdventureLink | null>
  publicLinkForName(adventureName: string): Promise<PublicAdventureLink | null>
  withOwned<Result>(
    accountId: bigint,
    adventureId: bigint,
    action: (scope: OwnedAdventureScope) => Promise<Result>
  ): Promise<OwnedResult<Result>>
  updateSettings(
    accountId: bigint,
    adventureId: bigint,
    patch: AdventureSettingsPatch
  ): Promise<WriteResult>
  updateCharacters(
    accountId: bigint,
    adventureId: bigint,
    patch: AdventureCharacterSettingsPatch
  ): Promise<WriteResult | 'removalChanged'>
  reorder(accountId: bigint, adventureIds: readonly bigint[]): Promise<WriteResult>
  reorderCharacters(
    accountId: bigint,
    adventureId: bigint,
    characters: readonly TimelineCharacter[]
  ): Promise<WriteResult>
  unlink(accountId: bigint, adventureId: bigint): Promise<WriteResult>
}
