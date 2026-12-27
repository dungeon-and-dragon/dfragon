import type {
  AdventureCharacterSettingsPatch,
  AdventureSettingsPatch,
  TimelineCharacter
} from '@dfragon/database'
import { TimelineSyncRequestService } from '#application/character-timeline/index.js'
import { AdventureAccessFailure } from '#domain/adventure-guild/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { AdventureGuildService, noSeasonBackfill } from './service.js'
import type { AdventureSettingsRepository, OwnedAdventureScope } from './repository.js'

type ManagedScope = Pick<
  OwnedAdventureScope,
  'adventureId' | 'adventureName' | 'readCharacters'
> & {
  readonly service: AdventureGuildService
}

export class AdventureSettingsService {
  constructor(
    private readonly repository: AdventureSettingsRepository,
    private readonly onRemovalChanged: () => void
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
    const response = await this.repository.withOwned(accountId, adventureId, async (scope) => {
      const { timelineRequests, repository, adventureName, readCharacters } = scope
      const timeline =
        timelineRequests !== undefined
          ? new TimelineSyncRequestService(timelineRequests, { now: () => new Date() })
          : undefined
      const requestTimelineSync =
        timeline !== undefined
          ? (characters: Parameters<TimelineSyncRequestService['request']>[0]) =>
              timeline.request(characters, { enhancementBackfill: false })
          : undefined
      const service = new AdventureGuildService(
        repository,
        requestTimelineSync,
        timeline ?? noSeasonBackfill
      )

      return action({ service, adventureId, adventureName, readCharacters })
    })
    if (response.kind === 'owned') {
      return response.result
    }

    throw new AdventureAccessFailure(response.kind)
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

  private assertSaved(result: 'saved' | 'notFound' | 'needsVerification' | 'invalidSelection') {
    if (result !== 'saved') {
      throw new AdventureAccessFailure(result)
    }
  }
}
