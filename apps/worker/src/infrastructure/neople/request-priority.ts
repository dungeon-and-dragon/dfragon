import { addAbortListener } from 'node:events'
import {
  NeopleRequestFailure,
  type ScheduleNeopleRequest,
  isNeopleKeyRejected
} from '@dfragon/neople'
import PQueue from 'p-queue'
import type { WorkerNeople } from './character-collection.js'

const PRIORITY = 1
const NORMAL = 0

function stopped() {
  return new NeopleRequestFailure('unavailable', { keyUnavailable: true })
}

function interrupted(error: NeopleRequestFailure) {
  const { upstream } = error

  if (error.keyUnavailable || error.blockedBy) {
    return true
  }

  if (!upstream) {
    return false
  }

  return (
    isNeopleKeyRejected(upstream) ||
    upstream.status === 429 ||
    upstream.code === 'API002' ||
    upstream.code === 'DNF980'
  )
}

// 타임라인 동기화는 priorityNeople로 부르고, 기다리는 수집과 배치 job의 호출보다 먼저 나간다(ADR 0091).
export function pacePrioritizedNeopleRequests<Client extends WorkerNeople>(
  createClient: (
    schedule: ScheduleNeopleRequest,
    feature: 'collection' | 'batch' | 'timeline'
  ) => Client,
  { concurrency, requestsPerSecond }: { concurrency: number; requestsPerSecond: number }
) {
  const queue = new PQueue({ concurrency })
  const interval = Math.ceil(1000 / requestsPerSecond)
  const failures = new Map<string, number>()
  const shutdown = new AbortController()
  let resumeTimer: NodeJS.Timeout | undefined

  function resumeAfterFetch() {
    const nextStart = performance.now() + interval

    function resume() {
      const remaining = nextStart - performance.now()

      if (remaining > 0 && !shutdown.signal.aborted) {
        resumeTimer = setTimeout(resume, Math.ceil(remaining))

        return
      }

      queue.start()
    }

    resume()
  }

  async function send<Result>(
    request: (onFetch?: () => void, signal?: AbortSignal) => Promise<Result>,
    signal?: AbortSignal
  ): Promise<Result> {
    if (shutdown.signal.aborted) {
      throw stopped()
    }

    signal?.throwIfAborted()

    // 허가 및 점검 확인에 걸린 시간은 전송 간격에 넣지 않는다.
    queue.pause()
    let sent = false
    const waiting = new AbortController()
    const cancellation = addAbortListener(shutdown.signal, () => waiting.abort(stopped()))
    const combined = signal ? AbortSignal.any([signal, waiting.signal]) : waiting.signal

    try {
      return await request(() => {
        sent = true
        cancellation[Symbol.dispose]()
        resumeAfterFetch()
      }, combined)
    } catch (error) {
      if (!(error instanceof NeopleRequestFailure)) {
        throw error
      }

      const { kind, upstream } = error

      if (sent) {
        const reason =
          upstream !== undefined ? `${upstream.status}/${upstream.code ?? 'none'}` : kind
        failures.set(reason, (failures.get(reason) ?? 0) + 1)
      }

      if (interrupted(error) || shutdown.signal.aborted) {
        throw new NeopleRequestFailure('unavailable', {
          keyUnavailable: true,
          upstream,
          blockedBy: error.blockedBy
        })
      }

      throw error
    } finally {
      if (!sent) {
        cancellation[Symbol.dispose]()
        queue.start()
      }
    }
  }

  const pace =
    (priority: number): ScheduleNeopleRequest =>
    async (request, signal) => {
      if (shutdown.signal.aborted) {
        throw stopped()
      }

      return queue.add(() => send(request, signal), { priority })
    }

  const normal = pace(NORMAL)
  const collection = createClient(normal, 'collection')
  const batch = createClient(normal, 'batch')
  const neople = { ...batch, characterBasic: collection.characterBasic }
  const priorityNeople = createClient(pace(PRIORITY), 'timeline')

  return {
    neople,
    priorityNeople,
    async close() {
      shutdown.abort()
      clearTimeout(resumeTimer)

      // clear()는 대기 중인 호출의 Promise를 끝내지 않으므로 전송 전에 거절하며 큐를 비운다.
      queue.start()
      await queue.onIdle()
    },
    drainFailures() {
      const drained = [...failures]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([reason, count]) => `${reason}=${count}`)
        .join(',')
      failures.clear()

      return drained
    }
  }
}
