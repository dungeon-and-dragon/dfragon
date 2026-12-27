import { addAbortListener } from 'node:events'
import { type ScheduleNeopleRequest, NeopleRequestFailure } from '@dfragon/neople'
import PQueue from 'p-queue'

const REQUEST_INTERVAL_MS = 200
const MAX_CONCURRENT_REQUESTS = 2
const MAX_QUEUED_REQUESTS = 32
const MAX_WAIT_MS = 10_000

export function createDevelopmentNeopleScheduler(): ScheduleNeopleRequest {
  const queue = new PQueue({ concurrency: MAX_CONCURRENT_REQUESTS })
  let waitingCount = 0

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

    if (waitingCount >= MAX_QUEUED_REQUESTS) {
      throw new NeopleRequestFailure('unavailable', { blockedBy: 'queueFull' })
    }

    let sent = false
    waitingCount++
    const deadline = new AbortController()
    const waiting = signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal
    const expiry = setTimeout(() => {
      deadline.abort(new NeopleRequestFailure('unavailable', { blockedBy: 'queueTimeout' }))
    }, MAX_WAIT_MS).unref()

    // p-queue는 실행 중 취소하면 본문과 lease 반환이 끝나기 전에 동시 실행 수를 줄인다.
    const queued = new AbortController()
    const cancellation = addAbortListener(waiting, () => queued.abort(waiting.reason))

    try {
      return await queue.add(
        async () => {
          queue.pause()

          try {
            return await request(() => {
              cancellation[Symbol.dispose]()
              sent = true
              waitingCount--
              clearTimeout(expiry)
              resumeAfterFetch()
            }, waiting)
          } finally {
            if (!sent) {
              queue.start()
            }
          }
        },
        { signal: queued.signal }
      )
    } finally {
      if (!sent) {
        waitingCount--
      }

      clearTimeout(expiry)
      cancellation[Symbol.dispose]()
    }
  }
}
