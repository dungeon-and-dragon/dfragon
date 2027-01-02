import type {
  AdventureCharacterSettingsPatch,
  AdventureSettingsPatch,
  TimelineCharacter
} from '@dfragon/database'
import { TimelineSyncRequestService } from '#application/character-timeline/index.js'
import { AdventureAccessFailure } from '#domain/adventure-guild/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { LRUCache } from 'lru-cache'
import { AdventureGuildService, noSeasonBackfill } from './service.js'
import type { AdventureSettingsRepository, OwnedAdventureScope } from './repository.js'
import type { AdventureSetupWarningRefresh } from './setup-warning-refresh.js'

type ManagedScope = Pick<
  OwnedAdventureScope,
  'adventureId' | 'adventureName' | 'readCharacters'
> & {
  readonly service: AdventureGuildService
}

const PUBLIC_REFRESH_COOLDOWN_MS = 5 * 60_000
const PUBLIC_REFRESH_CACHE_MAX = 4096
const timelineClock = { now: () => new Date() }

export class AdventureSettingsService {
  private readonly publicRefreshCooldowns = new LRUCache<bigint, true>({
    max: PUBLIC_REFRESH_CACHE_MAX,
    ttl: PUBLIC_REFRESH_COOLDOWN_MS
  })
  private readonly publicRefreshRequests = new Map<bigint, Promise<void>>()

  constructor(
    private readonly repository: AdventureSettingsRepository,
    private readonly onRemovalChanged: () => void,
    private readonly setupWarningRefresh?: AdventureSetupWarningRefresh
  ) {}

  listOwned(accountId: bigint) {
    return this.repository.listOwned(accountId)
  }

  legacyCharacters(adventureName: string) {
    return this.repository.legacyCharacters(adventureName)
  }

  publicCharacters(adventureId: bigint) {
    return this.repository.publicCharacters(adventureId)
  }

  publicWeekly(adventureId: bigint) {
    return this.repository.publicWeekly(adventureId)
  }

  async publicAdventureRefreshPending(adventureId: bigint): Promise<boolean> {
    const { characters, timelinePending } =
      await this.repository.readPublicRefreshStatus(adventureId)

    return timelinePending || this.setupWarningRefresh?.isPending(adventureId, characters) === true
  }

  async refreshPublicAdventure(adventureId: bigint): Promise<void> {
    if (this.publicRefreshCooldowns.get(adventureId) !== undefined) {
      return
    }
    const existing = this.publicRefreshRequests.get(adventureId)
    if (existing !== undefined) {
      return existing
    }
    const request = this.startPublicRefresh(adventureId).finally(() => {
      this.publicRefreshRequests.delete(adventureId)
    })
    this.publicRefreshRequests.set(adventureId, request)

    return request
  }

  async publicActivity(adventureId: bigint, seasonId: number | undefined) {
    const activity = await this.repository.publicActivity(adventureId, seasonId)
    if (activity === undefined) {
      throw new CharacterDetailFailure('query')
    }

    return activity
  }

  publicLinkForName(adventureName: string) {
    return this.repository.publicLinkForName(adventureName)
  }

  publicLinkForCharacter(serverId: string, characterId: string) {
    return this.repository.publicLinkForCharacter({ serverId, characterId })
  }

  async withOwned<T>(
    accountId: bigint,
    adventureId: bigint,
    action: (scope: ManagedScope) => Promise<T>
  ) {
    return this.requireOwned(
      accountId,
      adventureId,
      ({ timelineRequests, repository, adventureName, readCharacters }) => {
        const timeline =
          timelineRequests !== undefined
            ? new TimelineSyncRequestService(timelineRequests, timelineClock)
            : undefined
        const service = new AdventureGuildService(repository, timeline ?? noSeasonBackfill)

        return action({ service, adventureId, adventureName, readCharacters })
      }
    )
  }

  async refreshAdventure(accountId: bigint, adventureId: bigint): Promise<void> {
    const characters = await this.requireOwned(
      accountId,
      adventureId,
      async ({ repository, timelineRequests }) => {
        if (timelineRequests === undefined) {
          return []
        }
        const rows = await repository.readAdventureCharacters(adventureId)
        const identities = rows.map(({ serverId, characterId }) => ({ serverId, characterId }))
        const timeline = new TimelineSyncRequestService(timelineRequests, timelineClock)
        await timeline.request(identities)

        return identities
      }
    )
    // 권한 확인과 타임라인 요청 transaction이 끝난 뒤에만 백그라운드 작업을 시작한다.
    this.setupWarningRefresh?.start(adventureId, characters)
  }

  async adventureRefreshPending(accountId: bigint, adventureId: bigint): Promise<boolean> {
    const timelinePending = await this.requireOwned(
      accountId,
      adventureId,
      async ({ repository, timelineRequests }) =>
        timelineRequests !== undefined && repository.hasAdventureTimelineSyncRequests(adventureId)
    )

    return timelinePending || this.setupWarningRefresh?.isPending(adventureId) === true
  }

  async updateSettings(accountId: bigint, adventureId: bigint, patch: AdventureSettingsPatch) {
    this.assertSaved(await this.repository.updateSettings(accountId, adventureId, patch))
  }

  async updateCharacters(
    accountId: bigint,
    adventureId: bigint,
    patch: AdventureCharacterSettingsPatch
  ) {
    const result = await this.repository.updateCharacters(accountId, adventureId, patch)

    if (result === 'removalChanged') {
      this.onRemovalChanged()

      return
    }

    this.assertSaved(result)
  }

  async reorder(accountId: bigint, adventureIds: readonly bigint[]) {
    this.assertSaved(await this.repository.reorder(accountId, adventureIds))
  }

  async reorderCharacters(
    accountId: bigint,
    adventureId: bigint,
    characters: readonly TimelineCharacter[]
  ) {
    this.assertSaved(await this.repository.reorderCharacters(accountId, adventureId, characters))
  }

  async unlink(accountId: bigint, adventureId: bigint) {
    this.assertSaved(await this.repository.unlink(accountId, adventureId))
  }

  private async startPublicRefresh(adventureId: bigint): Promise<void> {
    const characters = await this.repository.requestPublicRefresh(
      adventureId,
      (characters, repository) =>
        new TimelineSyncRequestService(repository, timelineClock).request(characters)
    )
    if (characters.length === 0) {
      return
    }
    this.publicRefreshCooldowns.set(adventureId, true)
    this.setupWarningRefresh?.start(adventureId, characters, 'public')
  }

  private async requireOwned<T>(
    accountId: bigint,
    adventureId: bigint,
    action: (scope: OwnedAdventureScope) => Promise<T>
  ): Promise<T> {
    const response = await this.repository.withOwned(accountId, adventureId, action)
    if (response.kind === 'owned') {
      return response.result
    }

    throw new AdventureAccessFailure(response.kind)
  }

  private assertSaved(result: 'saved' | 'notFound' | 'needsVerification' | 'invalidSelection') {
    if (result !== 'saved') {
      throw new AdventureAccessFailure(result)
    }
  }
}
