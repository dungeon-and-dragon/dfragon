import {
  NeopleRequestFailure,
  type ScheduleNeopleRequest,
  isNeopleKeyRejected
} from '@dfragon/neople'
import PQueue from 'p-queue'
import type { WorkerNeople } from './character-collection.js'

const PRIORITY = 1
const NORMAL = 0
const RATE_LIMITED_CODE = 'API002'
const RATE_LIMITED_REST_MS = 60_000

// 타임라인 동기화는 priorityNeople로 부르고, 기다리는 수집과 배치 job의 호출보다 먼저 나간다(ADR 0091).
// p-throttle은 부를 때 나갈 시각을 정해 두어 늦게 온 호출을 앞으로 보낼 수 없어, 나갈 때 순서를 정하는 p-queue를 쓴다.
export function pacePrioritizedNeopleRequests(
  createClient: (
    schedule: ScheduleNeopleRequest,
    ensureKeyAvailable: () => void,
    feature: 'collection' | 'batch' | 'timeline'
  ) => WorkerNeople,
  { concurrency, requestsPerSecond }: { concurrency: number; requestsPerSecond: number }
) {
  const queue = new PQueue({ concurrency })
  const interval = Math.ceil(1000 / requestsPerSecond)
  const failures = new Map<string, number>()
  let restingUntil = 0
  let rejected = false

  function isKeyUnavailable(): boolean {
    return rejected || Date.now() < restingUntil
  }

  function ensureKeyAvailable(): void {
    if (isKeyUnavailable()) {
      throw new NeopleRequestFailure('unavailable', { keyUnavailable: true })
    }
  }

  async function send<Result>(request: (onFetch?: () => void) => Promise<Result>): Promise<Result> {
    // 대기열에 들어간 뒤 다른 요청이 key 사용을 멈췄을 수 있다.
    ensureKeyAvailable()

    queue.pause()
    let sent = false

    try {
      return await request(() => {
        sent = true
        setTimeout(() => queue.start(), interval)
      })
    } catch (error) {
      if (!sent || !(error instanceof NeopleRequestFailure)) {
        throw error
      }

      const { kind, upstream } = error
      const reason = upstream !== undefined ? `${upstream.status}/${upstream.code ?? 'none'}` : kind
      failures.set(reason, (failures.get(reason) ?? 0) + 1)

      if (upstream === undefined || upstream.code === 'DNF980') {
        throw error
      }

      const { code, status } = upstream

      if (isNeopleKeyRejected(upstream)) {
        rejected = true
      } else if (status === 429 || code === RATE_LIMITED_CODE) {
        restingUntil = Date.now() + RATE_LIMITED_REST_MS
      } else {
        throw error
      }

      throw new NeopleRequestFailure('unavailable', { keyUnavailable: true, upstream })
    } finally {
      if (!sent) {
        queue.start()
      }
    }
  }

  const pace =
    (priority: number): ScheduleNeopleRequest =>
    async (request) => {
      ensureKeyAvailable()

      return queue.add(() => send(request), { priority })
    }

  const normal = pace(NORMAL)
  const collection = createClient(normal, ensureKeyAvailable, 'collection')
  const batch = createClient(normal, ensureKeyAvailable, 'batch')
  const neople = { ...batch, characterBasic: collection.characterBasic }
  const priorityNeople = createClient(pace(PRIORITY), ensureKeyAvailable, 'timeline')

  return {
    neople,
    priorityNeople,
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
