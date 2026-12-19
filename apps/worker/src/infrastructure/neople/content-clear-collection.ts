import type { NeopleClient } from '@dfragon/neople'
import type { CreateClearTimeline } from '#application/content-clears/ports.js'
import { CLEAR_CODES } from '@dfragon/server-core/domain/character-timeline/index.js'
import { CLEAR_CONTENTS } from '@dfragon/server-core/domain/content-clears/index.js'
import { createNeopleCharacterTimeline } from '@dfragon/server-core/infrastructure/neople/index.js'

const sortCodes = (codes: readonly number[]) =>
  [...new Set(codes)].sort((left, right) => left - right)

// 레이드, 레기온 기록은 집계 대상 목록과 상관없이 모두 저장하므로 늘 받는다.
const CLEAR_TIMELINE_CODES = sortCodes([
  ...CLEAR_CODES,
  ...CLEAR_CONTENTS.flatMap(({ rule }) => (rule.type === 'clear' ? rule.codes : [rule.code]))
])

export function createNeopleClearTimeline(
  neople: Pick<NeopleClient, 'characterTimeline'>
): CreateClearTimeline {
  return (onRequest) =>
    createNeopleCharacterTimeline(
      {
        characterTimeline: (identity, query) => {
          onRequest()

          return neople.characterTimeline(identity, query)
        }
      },
      CLEAR_TIMELINE_CODES
    )
}
