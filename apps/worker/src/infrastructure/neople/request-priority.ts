import { NeopleRequestFailure, type ScheduleNeopleRequest } from '@dfragon/neople'
import PQueue from 'p-queue'
import type { WorkerNeople } from './character-collection.js'

const PRIORITY = 1
const NORMAL = 0
const RATE_LIMITED_CODE = 'API002'
const RATE_LIMITED_REST_MS = 60_000
const REJECTED_KEY_CODES: ReadonlySet<string> = new Set(['API000', 'API003', 'API004', 'API005'])

// worker에서 upstream 응답과 key 오류 없이 unavailable을 반환하는 경로는 전송 전 점검 차단이다.
function isMaintenanceFailure(error: NeopleRequestFailure) {
  return (
    error.upstream?.code === 'DNF980' ||
    (error.kind === 'unavailable' && !error.keyUnavailable && error.upstream === undefined)
  )
}

type NeopleDispatch = <Result>(
  request: (neople: WorkerNeople) => Promise<Result>
) => Promise<Result>

function dispatchNeople(dispatch: NeopleDispatch): WorkerNeople {
  return {
    auction: (query) => dispatch((neople) => neople.auction(query)),
    characterBasic: (identity) => dispatch((neople) => neople.characterBasic(identity)),
    characterTimeline: (identity, query) =>
      dispatch((neople) => neople.characterTimeline(identity, query)),
    multiItems: (itemIds, signal) => dispatch((neople) => neople.multiItems(itemIds, signal)),
    searchItems: (query) => dispatch((neople) => neople.searchItems(query))
  }
}

// 타임라인 동기화는 priorityNeople로 부르고, 기다리는 수집과 배치 job의 호출보다 먼저 나간다(ADR 0091).
// p-throttle은 부를 때 나갈 시각을 정해 두어 늦게 온 호출을 앞으로 보낼 수 없어, 나갈 때 순서를 정하는 p-queue를 쓴다.
export function pacePrioritizedNeopleRequests(
  createClient: (schedule: ScheduleNeopleRequest, ensureKeyAvailable: () => void) => WorkerNeople,
  { concurrency, requestsPerSecond }: { concurrency: number; requestsPerSecond: number },
  maintenance?: { isBlocked(): boolean; waitUntilAvailable(): Promise<void> }
) {
  const queue = new PQueue({ concurrency })
  const interval = Math.ceil(1000 / requestsPerSecond)
  // 큐에서 꺼낸 뒤 일정 조회가 늦어져도 실제 전송을 시작하기 전에는 다음 요청을 꺼내지 않는다.
  let onFetch: (() => void) | undefined
  const client = createClient((request) => request(onFetch), ensureKeyAvailable)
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

  async function send<Result>(request: (neople: WorkerNeople) => Promise<Result>): Promise<Result> {
    // 대기열에 들어간 뒤 다른 요청이 key 사용을 멈췄을 수 있다.
    ensureKeyAvailable()

    queue.pause()
    const sent = () => {
      onFetch = undefined
      setTimeout(() => queue.start(), interval)
    }

    onFetch = sent

    try {
      return await request(client)
    } catch (error) {
      // 전송 전에 점검이나 키 차단으로 중단된 요청은 Neople 호출 실패에 넣지 않는다.
      if (onFetch === sent || !(error instanceof NeopleRequestFailure)) {
        throw error
      }

      const { kind, upstream } = error
      const reason = upstream !== undefined ? `${upstream.status}/${upstream.code ?? 'none'}` : kind
      failures.set(reason, (failures.get(reason) ?? 0) + 1)

      if (upstream === undefined || upstream.code === 'DNF980') {
        throw error
      }

      const { code, status } = upstream
      if (
        status === 401 ||
        status === 403 ||
        (code !== undefined && REJECTED_KEY_CODES.has(code))
      ) {
        rejected = true
      } else if (status === 429 || code === RATE_LIMITED_CODE) {
        restingUntil = Date.now() + RATE_LIMITED_REST_MS
      } else {
        throw error
      }

      throw new NeopleRequestFailure('unavailable', { keyUnavailable: true, upstream })
    } finally {
      // 전송 전에 차단된 요청만 직접 큐를 연다. 이전 요청의 응답이 다음 요청의 대기를 풀지 않는다.
      if (onFetch === sent) {
        onFetch = undefined
        queue.start()
      }
    }
  }

  function enqueue<Result>(request: (neople: WorkerNeople) => Promise<Result>, priority: number) {
    ensureKeyAvailable()

    if (maintenance?.isBlocked()) {
      throw new NeopleRequestFailure('unavailable')
    }

    return queue.add(() => send(request), { priority })
  }

  // 수집과 배치 작업은 큐 밖에서 기다리고, 타임라인은 요청 행을 되돌리도록 실패를 전달한다.
  const priorityNeople = dispatchNeople(async (request) => {
    try {
      return await enqueue(request, PRIORITY)
    } catch (error) {
      if (error instanceof NeopleRequestFailure && isMaintenanceFailure(error)) {
        throw new NeopleRequestFailure('unavailable', {
          keyUnavailable: true,
          upstream: error.upstream
        })
      }

      throw error
    }
  })

  const neople = dispatchNeople(async (request) => {
    for (;;) {
      if (maintenance) {
        await maintenance.waitUntilAvailable()
      }

      try {
        return await enqueue(request, NORMAL)
      } catch (error) {
        if (
          !(error instanceof NeopleRequestFailure) ||
          !maintenance ||
          !isMaintenanceFailure(error)
        ) {
          throw error
        }
      }
    }
  })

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
