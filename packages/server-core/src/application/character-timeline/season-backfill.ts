import type { SeasonBackfillState, TimelineRange } from '@dfragon/database'
import {
  type SeasonBackfillJob,
  TIMELINE_COLLECTION_START,
  splitTimelineRanges
} from '#domain/character-timeline/index.js'
import type { FetchCharacterTimeline } from './ports.js'
import type { SeasonBackfillRepository } from './repository.js'
import { type TimelineItemDictionary, lookupStoredTimeline } from './stored-timeline.js'

const MINUTE_MS = 60_000

function backfillStart(range: TimelineRange, state: SeasonBackfillState | undefined): Date {
  if (state === undefined) {
    return range.start
  }

  return new Date(Math.max(state.backfilledUntil.getTime() + MINUTE_MS, range.start.getTime()))
}

export class SeasonBackfillService {
  constructor(
    private readonly repository: SeasonBackfillRepository,
    private readonly fetchTimeline: FetchCharacterTimeline,
    private readonly itemDictionary: TimelineItemDictionary
  ) {}

  // 끝까지 받은 캐릭터는 다시 부르지 않는다. 실패하면 그 자리에서 멈추고, 다음 요청이 저장한 구간 뒤부터 이어 받는다.
  async backfill({ character, seasonId, range }: SeasonBackfillJob): Promise<void> {
    if (range.start < TIMELINE_COLLECTION_START) {
      return
    }

    const state = await this.repository.readState(character, seasonId)

    if (state?.completedAt != null) {
      return
    }

    // 구간 교체가 받은 위치를 그 구간 끝으로 덮어쓰므로 앞 구간부터 차례로 저장한다.
    for (const part of splitTimelineRanges(backfillStart(range, state), range.end)) {
      const inputs = await this.fetchTimeline(character, part)
      const timeline = await lookupStoredTimeline(inputs, this.itemDictionary)
      await this.repository.replaceRange(character, seasonId, part, timeline)
    }

    await this.repository.recordCompleted(character, seasonId)
  }
}
