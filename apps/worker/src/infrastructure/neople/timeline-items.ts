import { NeopleRequestFailure } from '@dfragon/neople'
import type { FetchItemDetails } from '@dfragon/server-core/application/item-dictionary/ports.js'
import { createNeopleItemDetails } from '@dfragon/server-core/infrastructure/neople/index.js'
import type { WorkerNeople } from './character-collection.js'

export function createTimelineItemDetails(
  neople: Pick<WorkerNeople, 'multiItems'>,
  onUnavailable: () => void
): FetchItemDetails {
  // 공용 사전 조회가 오류 원인을 지우기 전에 이 요청의 차단 여부를 남긴다.
  return createNeopleItemDetails({
    async multiItems(ids, signal) {
      try {
        return await neople.multiItems(ids, signal)
      } catch (error) {
        if (
          error instanceof NeopleRequestFailure &&
          (error.keyUnavailable || error.blockedBy === 'maintenance')
        ) {
          onUnavailable()
        }

        throw error
      }
    }
  })
}
