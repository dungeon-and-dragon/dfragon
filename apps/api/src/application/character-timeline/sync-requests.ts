import type { TimelineCharacter, TimelineSyncRequest } from '@dfragon/database'
import { isSyncedRecently } from '@dfragon/server-core/application/character-timeline/index.js'
import {
  type SeasonBackfillJob,
  TIMELINE_COLLECTION_START
} from '@dfragon/server-core/domain/character-timeline/index.js'
import type { TimelineSyncRequestRepository } from './repository.js'

const characterKey = ({ serverId, characterId }: TimelineCharacter) => `${serverId}/${characterId}`

const syncRequest = ({ serverId, characterId }: TimelineCharacter): TimelineSyncRequest => ({
  kind: 'sync',
  serverId,
  characterId,
  seasonId: 0
})

export type TimelineSyncRequestPorts = {
  now: () => Date
}

export class TimelineSyncRequestService {
  constructor(
    private readonly repository: TimelineSyncRequestRepository,
    private readonly ports: TimelineSyncRequestPorts
  ) {}

  async request(characters: readonly TimelineCharacter[]): Promise<void> {
    if (characters.length === 0) {
      return
    }

    const states = new Map(
      (await this.repository.readStates(characters)).map((state) => [characterKey(state), state])
    )
    const now = this.ports.now()
    const requests: TimelineSyncRequest[] = []

    for (const character of characters) {
      const state = states.get(characterKey(character))

      if (!isSyncedRecently(state, now)) {
        requests.push(syncRequest(character))
      }
    }

    if (requests.length > 0) {
      await this.repository.request(requests)
    }
  }

  async requestSeasonBackfill(jobs: readonly SeasonBackfillJob[]): Promise<void> {
    const requests = jobs
      .filter(({ range }) => range.start >= TIMELINE_COLLECTION_START)
      .map(({ character, seasonId }) => ({
        ...syncRequest(character),
        kind: 'season-backfill' as const,
        seasonId
      }))

    if (requests.length > 0) {
      await this.repository.request(requests)
    }
  }

  // 옛 시즌 받기 요청 행이 남아 있는 시즌이 받는 중인 시즌이다.
  async readSeasonBackfillRunning(
    characters: readonly TimelineCharacter[]
  ): Promise<ReadonlySet<number>> {
    if (characters.length === 0) {
      return new Set()
    }

    return new Set(await this.repository.readSeasonBackfillSeasons(characters))
  }
}
