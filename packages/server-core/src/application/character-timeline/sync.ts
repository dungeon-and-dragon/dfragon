import type { TimelineCharacter, TimelineSyncState } from '@dfragon/database'
import { isRecentlyActive } from '#domain/character-activity.js'
import {
  type StoredTimeline,
  TIMELINE_RECORD_DELAY_MS,
  TimelineFailure,
  type TimelineSyncFailure,
  type TimelineInputs,
  splitTimelineRanges
} from '#domain/character-timeline/index.js'
import type { FetchCharacterTimeline } from './ports.js'
import type { TimelineSyncRepository } from './repository.js'
import { type TimelineItemDictionary, lookupStoredTimeline } from './stored-timeline.js'

// 중천 시즌 시작이다. 그 전 이력은 받지 않는다(#1175).
export const TIMELINE_COLLECTION_START = new Date('2025-01-09T06:00:00+09:00')
// 처음 보는 캐릭터는 최근 기록만 받고, 그 전 기록은 모험단 활동의 시즌 받기로 받는다.
// 모험단 조회 한 번이 캐릭터 전원의 시즌 전체 이력을 받아 DB 디스크를 하루 30GB씩 채웠다(2026-12-01).
const FIRST_SYNC_MS = 7 * 24 * 60 * 60 * 1000
const RESYNC_INTERVAL_MS = 60 * 60 * 1000

class ItemDictionaryFailure extends Error {}

function syncFailureOf(error: unknown): TimelineSyncFailure {
  if (error instanceof TimelineFailure) {
    return `neople-${error.kind}`
  }

  if (error instanceof ItemDictionaryFailure) {
    return 'item-dictionary'
  }

  return 'database'
}

function syncStart(state: TimelineSyncState | undefined, until: Date): Date {
  const syncedUntil = state?.syncedUntil
  if (syncedUntil == null) {
    const firstSyncStart = Math.max(
      until.getTime() - FIRST_SYNC_MS,
      TIMELINE_COLLECTION_START.getTime()
    )

    return new Date(firstSyncStart)
  }

  return new Date(
    Math.max(syncedUntil.getTime() - TIMELINE_RECORD_DELAY_MS, TIMELINE_COLLECTION_START.getTime())
  )
}

function latestOccurredAt({ events, items }: TimelineInputs): Date | undefined {
  const times = [...events, ...items].map((row) => row.occurredAt.getTime())

  if (times.length === 0) {
    return undefined
  }

  return new Date(Math.max(...times))
}

// 1시간 안에 성공했으면 동기화는 Neople을 부르지 않고 끝나, 요청을 넣는 쪽도 이 판정으로 요청하지 않는다.
export function isSyncedRecently(
  state: Pick<TimelineSyncState, 'lastSucceededAt'> | undefined,
  now: Date
): boolean {
  const lastSucceededAt = state?.lastSucceededAt
  if (lastSucceededAt == null) {
    return false
  }

  return now.getTime() - lastSucceededAt.getTime() < RESYNC_INTERVAL_MS
}

export class TimelineSyncService {
  constructor(
    private readonly repository: TimelineSyncRepository,
    private readonly fetchTimeline: FetchCharacterTimeline,
    private readonly itemDictionary: TimelineItemDictionary,
    private readonly now: () => Date = () => new Date()
  ) {}

  // 사전을 채우지 못하면 갯수로 둘 획득을 가를 수 없어 그 구간을 저장하지 않고 동기화 실패로 남긴다.
  private async storedTimeline(
    inputs: TimelineInputs,
    reportItemDictionaryFailure: () => void
  ): Promise<StoredTimeline> {
    try {
      return await lookupStoredTimeline(inputs, this.itemDictionary)
    } catch (error) {
      reportItemDictionaryFailure()
      throw new ItemDictionaryFailure('Item dictionary lookup failed', { cause: error })
    }
  }

  async sync(character: TimelineCharacter, reportItemDictionaryFailure: () => void): Promise<void> {
    try {
      const state = await this.repository.readSyncState(character)
      const until = this.now()

      if (isSyncedRecently(state, until)) {
        return
      }

      let lastActiveAt: Date | undefined

      // 구간 교체가 synced_until을 그 구간 끝으로 덮어쓰므로 앞 구간부터 차례로 저장한다.
      for (const range of splitTimelineRanges(syncStart(state, until), until)) {
        const inputs = await this.fetchTimeline(character, range)
        const timeline = await this.storedTimeline(inputs, reportItemDictionaryFailure)
        await this.repository.replaceRange(character, range, timeline)
        lastActiveAt = latestOccurredAt(inputs) ?? lastActiveAt
      }

      if (lastActiveAt !== undefined && isRecentlyActive(lastActiveAt, until)) {
        await this.repository.recordActive(character, lastActiveAt)
      }

      await this.repository.recordSuccess(character)
    } catch (error) {
      await this.repository.recordFailure(character, syncFailureOf(error))
    }
  }
}
