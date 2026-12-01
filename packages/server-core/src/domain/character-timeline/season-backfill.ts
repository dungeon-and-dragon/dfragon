import type { StoredSeason, TimelineCharacter, TimelineRange } from '@dfragon/database'
import { NEOPLE_TIMELINE_START } from './ranges.js'

const MINUTE_MS = 60_000

export type SeasonBackfillTarget = {
  character: TimelineCharacter
  seasonId: number
}

export type SeasonBackfillJob = SeasonBackfillTarget & { range: TimelineRange }

export function toSeasonTimelineStart(startsAt: Date): Date {
  const start = Math.max(startsAt.getTime(), NEOPLE_TIMELINE_START.getTime())

  return new Date(start)
}

// 끝은 endsBefore 직전 분이다. 구간은 양 끝을 포함해, endsBefore 분까지 넣으면 그 분의 정기 동기화 행까지 바꾼다.
export function toSeasonBackfillRange(startsAt: Date, endsBefore: Date): TimelineRange {
  const start = toSeasonTimelineStart(startsAt)
  const end = new Date(endsBefore.getTime() - MINUTE_MS)

  return { start, end }
}

// 정기 동기화가 처음 받은 시각부터는 그 동기화가 받으므로, 다음 시즌 시작과 그 시각 가운데 이른 쪽 직전 분까지 받는다.
// 아직 정기 동기화를 하지 않은 캐릭터는 지금까지 받는다. 받을 구간이 없으면 undefined다.
export function toCharacterSeasonBackfillRange(
  startsAt: Date,
  nextStartsAt: Date | undefined,
  syncedFrom: Date | null,
  now: Date
): TimelineRange | undefined {
  const coveredFrom = syncedFrom ?? now
  const endsBefore =
    nextStartsAt !== undefined && nextStartsAt < coveredFrom ? nextStartsAt : coveredFrom
  const range = toSeasonBackfillRange(startsAt, endsBefore)

  if (range.end < range.start) {
    return undefined
  }

  return range
}

export function findSeasonBackfillRange(
  seasons: readonly Pick<StoredSeason, 'id' | 'startsAt'>[],
  seasonId: number,
  syncedFrom: Date | null,
  now: Date
): TimelineRange | undefined {
  const ordered = seasons.toSorted(
    (left, right) => left.startsAt.getTime() - right.startsAt.getTime()
  )
  const index = ordered.findIndex(({ id }) => id === seasonId)
  const season = ordered[index]

  if (season === undefined || season.startsAt > now) {
    return undefined
  }

  return toCharacterSeasonBackfillRange(
    season.startsAt,
    ordered[index + 1]?.startsAt,
    syncedFrom,
    now
  )
}
