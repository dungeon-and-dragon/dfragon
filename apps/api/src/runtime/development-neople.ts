import { addAbortListener } from 'node:events'
import { type ScheduleNeopleRequest, NeopleRequestFailure } from '@dfragon/neople'
import PQueue from 'p-queue'

const REQUEST_INTERVAL_MS = 200
const MAX_CONCURRENT_REQUESTS = 2
const MAX_QUEUED_REQUESTS = 32
const MAX_WAIT_MS = 10_000

export function createDevelopmentNeopleScheduler(): ScheduleNeopleRequest {
  const queue = new PQueue({ concurrency: MAX_CONCURRENT_REQUESTS })

  function resumeAfterFetch() {
    const nextStart = performance.now() + REQUEST_INTERVAL_MS

    function resume() {
      const remaining = nextStart - performance.now()

      if (remaining > 0) {
        setTimeout(resume, Math.ceil(remaining))

        return
      }

      queue.start()
    }

    resume()
  }

  return async (request, signal) => {
    signal?.throwIfAborted()
    if (queue.size >= MAX_QUEUED_REQUESTS) {
      throw new NeopleRequestFailure('unavailable')
    }

    const waiting = new AbortController()
    const deadline = AbortSignal.timeout(MAX_WAIT_MS)
    const cancellation = signal && addAbortListener(signal, () => waiting.abort(signal.reason))
    const expiry = addAbortListener(deadline, () => {
      waiting.abort(new NeopleRequestFailure('unavailable'))
    })
    try {
      return await queue.add(
        async () => {
          cancellation?.[Symbol.dispose]()
          expiry[Symbol.dispose]()

          // 점검 일정 갱신이 끝나고 실제 전송을 시작한 시각부터 다음 요청까지의 간격을 잰다.
          queue.pause()
          let sent = false

          try {
            return await request(() => {
              sent = true
              resumeAfterFetch()
            })
          } finally {
            if (!sent) {
              queue.start()
            }
          }
        },
        { signal: waiting.signal }
      )
    } finally {
      cancellation?.[Symbol.dispose]()
      expiry[Symbol.dispose]()
    }
  }
}
