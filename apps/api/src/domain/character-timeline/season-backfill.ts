import type { SeasonBackfillState, TimelineCharacter } from '@dfragon/database'
import {
  type SeasonBackfillJob,
  splitTimelineRanges,
  toCharacterSeasonBackfillRange
} from '@dfragon/server-core/domain/character-timeline/index.js'

export type SeasonBackfillProgress = {
  done: number
  total: number
}

export type SeasonBackfillSpan = {
  startsAt: Date
  nextStartsAt: Date | undefined
}

// syncedFrom은 정기 동기화가 처음 받은 시각이고, 아직 동기화하지 않은 캐릭터는 null이다.
export type SeasonBackfillCharacter = TimelineCharacter & { syncedFrom: Date | null }

function characterKey({ serverId, characterId }: TimelineCharacter): string {
  return `${serverId}/${characterId}`
}

function characterRange(
  { startsAt, nextStartsAt }: SeasonBackfillSpan,
  { syncedFrom }: SeasonBackfillCharacter,
  now: Date
) {
  return toCharacterSeasonBackfillRange(startsAt, nextStartsAt, syncedFrom, now)
}

// 정기 동기화가 시즌 전체를 받은 캐릭터는 받을 구간이 없어 세지 않는다.
// 받기는 앞 구간부터 저장하고 받은 위치를 그 구간 끝으로 옮기므로, 위치까지 끝난 구간을 받은 구간으로 센다.
// 아직 동기화하지 않은 캐릭터는 지금까지 받아 끝이 조회 때마다 달라지므로, 끝까지 받은 캐릭터는 모든 구간을 받은 것으로 센다.
export function toSeasonBackfillProgress(
  span: SeasonBackfillSpan,
  characters: readonly SeasonBackfillCharacter[],
  states: readonly SeasonBackfillState[],
  now: Date
): SeasonBackfillProgress {
  const stateOf = new Map(states.map((state) => [characterKey(state), state]))
  let done = 0
  let total = 0

  for (const character of characters) {
    const range = characterRange(span, character, now)

    if (range === undefined) {
      continue
    }

    const ranges = splitTimelineRanges(range.start, range.end)
    const state = stateOf.get(characterKey(character))

    total += ranges.length

    if (state?.completedAt != null) {
      done += ranges.length
    } else if (state !== undefined) {
      done += ranges.filter(({ end }) => end <= state.backfilledUntil).length
    }
  }

  return { done, total }
}

export function isSeasonBackfilled({ done, total }: SeasonBackfillProgress): boolean {
  return total > 0 && done === total
}

export function toSeasonBackfillJobs(
  characters: readonly SeasonBackfillCharacter[],
  seasonId: number,
  span: SeasonBackfillSpan,
  states: readonly SeasonBackfillState[],
  now: Date
): SeasonBackfillJob[] {
  const completed = new Set(
    states.filter(({ completedAt }) => completedAt !== null).map(characterKey)
  )

  return characters.flatMap((character) => {
    const range = characterRange(span, character, now)

    if (range === undefined || completed.has(characterKey(character))) {
      return []
    }

    const { serverId, characterId } = character

    return [{ character: { serverId, characterId }, seasonId, range }]
  })
}
