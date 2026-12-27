import ky, { isTimeoutError } from 'ky'
import type { NeopleCharacterIdentity, NeopleTestDependencies } from './client.js'
import { NeopleRequestFailure, neopleStatusFailureKind } from './failure.js'
import {
  type FetchTransport,
  type ScheduleNeopleRequest,
  scheduledFetch,
  sendNeopleRequest
} from './transport.js'

const NEOPLE_IMAGE_ORIGIN = 'https://img-api.neople.co.kr'
// API가 초상화 본문을 메모리에 모두 읽어 클라이언트로 넘기므로, 비정상적으로 큰 응답은 받는 도중 끊는다.
const MAX_IMAGE_BYTES = 4 * 1024 * 1024

export function neopleCharacterImageUrl({
  serverId,
  characterId
}: NeopleCharacterIdentity): string {
  return `${NEOPLE_IMAGE_ORIGIN}/df/servers/${encodeURIComponent(serverId)}/characters/${encodeURIComponent(characterId)}?zoom=1`
}

/** 이미지 서버는 API key를 받지 않으므로 key header 없이 부른다. */
function makeImageClient(
  fetch: FetchTransport | undefined,
  schedule: ScheduleNeopleRequest = sendNeopleRequest
) {
  const images = ky.create({
    redirect: 'error',
    retry: 0,
    throwHttpErrors: false,
    maxResponseSize: MAX_IMAGE_BYTES
  })

  return {
    async characterImage(
      identity: NeopleCharacterIdentity,
      signal: AbortSignal
    ): Promise<ArrayBuffer> {
      try {
        signal.throwIfAborted()

        return await schedule(async (onFetch, scheduledSignal) => {
          const url = neopleCharacterImageUrl(identity)
          const send = scheduledFetch(fetch, onFetch)
          const request = images.get(url, {
            fetch: send,
            headers: { Accept: 'image/png' },
            signal: scheduledSignal ?? signal
          })
          const response = await request
          if (!response.ok) {
            await response.body?.cancel().catch(() => undefined)
            throw new NeopleRequestFailure(neopleStatusFailureKind(response.status))
          }
          const contentType = response.headers
            .get('Content-Type')
            ?.split(';')[0]
            .trim()
            .toLowerCase()
          if (contentType !== 'image/png') {
            await response.body?.cancel().catch(() => undefined)
            throw new NeopleRequestFailure('api')
          }

          // ky의 body 메서드만 본문 읽기에도 timeout과 크기 상한을 건다.

          return await request.arrayBuffer()
        }, signal)
      } catch (error) {
        if (error instanceof NeopleRequestFailure) {
          throw error
        }

        if (isTimeoutError(error)) {
          throw new NeopleRequestFailure('timeout')
        }
        throw new NeopleRequestFailure('api', { cause: error })
      }
    }
  }
}

export type NeopleImageClient = ReturnType<typeof makeImageClient>

export function createNeopleImageClient(schedule?: ScheduleNeopleRequest): NeopleImageClient {
  return makeImageClient(undefined, schedule)
}

export function createNeopleImageClientForTest(
  deps: Pick<NeopleTestDependencies, 'fetch'>
): NeopleImageClient {
  return makeImageClient(deps.fetch)
}
