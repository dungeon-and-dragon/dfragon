import { addAbortListener } from 'node:events'
import { type ScheduleNeopleRequest, NeopleRequestFailure } from '@dfragon/neople'
import PQueue from 'p-queue'

const REQUEST_INTERVAL_MS = 200
const MAX_CONCURRENT_REQUESTS = 2
const MAX_QUEUED_REQUESTS = 32
const MAX_WAIT_MS = 10_000

export function createDevelopmentNeopleScheduler(): ScheduleNeopleRequest {
  const queue = new PQueue({
    concurrency: MAX_CONCURRENT_REQUESTS,
    intervalCap: 1,
    interval: REQUEST_INTERVAL_MS,
    strict: true
  })

  return async (request, signal) => {
    signal?.throwIfAborted()
    if (queue.size >= MAX_QUEUED_REQUESTS) {
      throw new NeopleRequestFailure('unavailable', { blockedBy: 'queueFull' })
    }

    const waiting = new AbortController()
    const deadline = AbortSignal.timeout(MAX_WAIT_MS)
    const cancellation = signal && addAbortListener(signal, () => waiting.abort(signal.reason))
    const expiry = addAbortListener(deadline, () => {
      waiting.abort(new NeopleRequestFailure('unavailable', { blockedBy: 'queueTimeout' }))
    })
    try {
      return await queue.add(
        () => {
          // 대기 중에만 큐에서 취소한다. 요청을 보낸 뒤에는 본문 읽기가 끝날 때까지 동시 요청에 센다.
          cancellation?.[Symbol.dispose]()
          expiry[Symbol.dispose]()

          return request()
        },
        { signal: waiting.signal }
      )
    } finally {
      cancellation?.[Symbol.dispose]()
      expiry[Symbol.dispose]()
    }
  }
}
