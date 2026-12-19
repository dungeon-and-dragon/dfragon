import { NeopleRequestFailure } from '@dfragon/neople'
import PQueue from 'p-queue'
import type { WorkerNeople } from './character-collection.js'

const PRIORITY = 1
const NORMAL = 0
const RATE_LIMITED_CODE = 'API002'
const RATE_LIMITED_REST_MS = 60_000
const REJECTED_KEY_CODES: ReadonlySet<string> = new Set(['API000', 'API003', 'API004', 'API005'])

type NeopleDispatch = <Result>(
  request: (neople: WorkerNeople) => Promise<Result>
) => Promise<Result>

function dispatchNeople(dispatch: NeopleDispatch): WorkerNeople {
  return {
    auction: (query) => dispatch((neople) => neople.auction(query)),
    character: (identity, section, signal) =>
      dispatch((neople) => neople.character(identity, section, signal)),
    characterBasic: (identity) => dispatch((neople) => neople.characterBasic(identity)),
    characterSkillStyle: (identity) => dispatch((neople) => neople.characterSkillStyle(identity)),
    characterTimeline: (identity, query) =>
      dispatch((neople) => neople.characterTimeline(identity, query)),
    charactersFame: (serverId, query) =>
      dispatch((neople) => neople.charactersFame(serverId, query)),
    jobs: () => dispatch((neople) => neople.jobs()),
    multiItems: (itemIds, signal) => dispatch((neople) => neople.multiItems(itemIds, signal)),
    searchItems: (query) => dispatch((neople) => neople.searchItems(query)),
    servers: () => dispatch((neople) => neople.servers())
  }
}

// 타임라인 동기화는 priorityNeople로 부르고, 기다리는 수집과 배치 job의 호출보다 먼저 나간다(ADR 0091).
// p-throttle은 부를 때 나갈 시각을 정해 두어 늦게 온 호출을 앞으로 보낼 수 없어, 나갈 때 순서를 정하는 p-queue를 쓴다.
export function pacePrioritizedNeopleRequests(
  client: WorkerNeople,
  { concurrency, requestsPerSecond }: { concurrency: number; requestsPerSecond: number }
) {
  const queue = new PQueue({
    concurrency,
    interval: Math.ceil(1000 / requestsPerSecond),
    intervalCap: 1,
    strict: true
  })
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

    try {
      return await request(client)
    } catch (error) {
      if (!(error instanceof NeopleRequestFailure)) {
        throw error
      }

      const { kind, upstream } = error
      const reason = upstream !== undefined ? `${upstream.status}/${upstream.code ?? 'none'}` : kind
      failures.set(reason, (failures.get(reason) ?? 0) + 1)

      if (upstream === undefined) {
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
    }
  }

  const pace = (priority: number) =>
    dispatchNeople(async (request) => {
      ensureKeyAvailable()

      return queue.add(() => send(request), { priority })
    })

  const neople = pace(NORMAL)
  const priorityNeople = pace(PRIORITY)

  return {
    neople,
    priorityNeople,
    isKeyUnavailable,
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
