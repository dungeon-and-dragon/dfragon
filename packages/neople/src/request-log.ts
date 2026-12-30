import { isRecord } from '@dfragon/lib/utils/shape-check'
import { NEOPLE_OPERATIONS, type NeopleOperation, startNeopleCallCounter } from './call-counter.js'
import { type NeopleRequestFailure, isNeopleKeyRejected } from './failure.js'

const FEATURES = [
  'characterSearch',
  'characterDetails',
  'catalog',
  'verification',
  'epicSoulRecovery',
  'todayGrade',
  'soulPrices',
  'amplifyPrices',
  'conversionPrices',
  'professionPrices',
  'labPrices',
  'packagePrices',
  'avatarPrices',
  'itemSearch',
  'skillRates',
  'collection',
  'timeline',
  'batch'
] as const
export type NeopleFeature = (typeof FEATURES)[number]
const SERVICES = ['api', 'api-dev', 'worker'] as const
type Service = (typeof SERVICES)[number]

function successResult(operation: NeopleOperation, data: unknown) {
  if (
    operation === 'character' ||
    operation === 'itemShop' ||
    operation === 'skill' ||
    !isRecord(data)
  ) {
    return 'success'
  }

  const page = operation === 'characterTimeline' ? data.timeline : data

  if (isRecord(page) && Array.isArray(page.rows) && page.rows.length === 0) {
    return 'empty'
  }

  return 'success'
}

function failureResult(error: NeopleRequestFailure, cancelled: boolean, errorStatus?: number) {
  const httpError = errorStatus !== undefined ? { status: errorStatus, code: undefined } : undefined
  const upstream = error.upstream ?? httpError

  if (upstream) {
    if (isNeopleKeyRejected(upstream)) {
      return 'keyRejected'
    }

    if (upstream.code === 'API002') {
      return 'API002'
    }

    if (upstream.status === 429) {
      return 'http429'
    }

    if (upstream.status === 503) {
      return 'http503'
    }

    return 'upstreamError'
  }

  if (error.kind === 'timeout') {
    return 'timeout'
  }

  if (cancelled) {
    return 'cancelled'
  }

  return 'requestError'
}

function rejectionReason(error: NeopleRequestFailure, cancelled: boolean) {
  if (cancelled) {
    return 'cancelled'
  }

  if (
    error.blockedBy === 'coordination' ||
    error.blockedBy === 'maintenance' ||
    error.blockedBy === 'queueFull' ||
    error.blockedBy === 'queueTimeout'
  ) {
    return error.blockedBy
  }

  if (error.keyUnavailable) {
    return 'keyUnavailable'
  }

  return 'beforeFetch'
}

interface RequestCounts {
  feature: NeopleFeature
  operation: NeopleOperation
  starts: number
  waitMs: number
  maxWaitMs: number
  results: Record<string, number>
  rejected: Record<string, number>
}

const SECOND_MS = 1000
const MAX_MISSING_SECONDS = 30

function createSecond(second: number, inFlight: number) {
  const requests = new Map<string, RequestCounts>()

  return {
    second,
    starts: 0,
    peakInFlight: inFlight,
    requests
  }
}

export function startNeopleRequestLog(service: Service, writeLine: (line: string) => void) {
  if (!SERVICES.includes(service)) {
    throw new TypeError('Unknown Neople service')
  }

  const calls = startNeopleCallCounter(writeLine)
  let inFlight = 0
  const firstSecond = Math.floor(Date.now() / SECOND_MS)
  let current = createSecond(firstSecond, 0)

  function flush() {
    if (!current.peakInFlight && !current.requests.size) {
      return
    }

    try {
      const requests = [...current.requests.values()]
      writeLine(
        JSON.stringify({
          code: 'NEOPLE_API_REQUESTS',
          service,
          second: current.second,
          starts: current.starts,
          peakInFlight: current.peakInFlight,
          inFlight,
          requests
        })
      )
    } catch {
      // stdout 장애가 실제 전송이나 동시 실행 수 복원을 막지 않는다.
    }
  }

  // timer가 늦어져도 전송과 완료를 각각 발생한 초에 기록한다.
  function rotate(now: number) {
    const second = Math.floor(now / SECOND_MS)

    if (current.second === second) {
      return
    }

    flush()

    // 시계가 크게 뛰어도 lease 수명보다 긴 공백을 동기 로그로 채우지 않는다.
    const end = Math.min(second, current.second + MAX_MISSING_SECONDS + 1)

    while (inFlight > 0 && current.second + 1 < end) {
      current = createSecond(current.second + 1, inFlight)
      flush()
    }

    current = createSecond(second, inFlight)
  }

  const timer = setInterval(() => rotate(Date.now()), SECOND_MS).unref()

  function observe(feature: NeopleFeature, operation: NeopleOperation) {
    if (!NEOPLE_OPERATIONS.includes(operation)) {
      throw new TypeError('Unknown Neople operation')
    }

    const queuedAt = Date.now()
    const key = `${feature}/${operation}`

    function counts(now: number) {
      rotate(now)
      const pending = current.requests.get(key)

      if (pending) {
        return pending
      }

      const entry: RequestCounts = {
        feature,
        operation,
        starts: 0,
        waitMs: 0,
        maxWaitMs: 0,
        results: {},
        rejected: {}
      }

      current.requests.set(key, entry)

      return entry
    }

    function recordWait() {
      const now = Date.now()
      const entry = counts(now)
      const wait = Math.max(0, now - queuedAt)

      entry.waitMs += wait
      entry.maxWaitMs = Math.max(entry.maxWaitMs, wait)

      return entry
    }

    function finish(result: string) {
      const { results } = counts(Date.now())

      inFlight--
      results[result] = (results[result] ?? 0) + 1
    }

    return {
      start() {
        recordWait().starts++
        inFlight++
        current.starts++
        current.peakInFlight = Math.max(current.peakInFlight, inFlight)
      },
      succeed(data: unknown) {
        finish(successResult(operation, data))
      },
      fail(error: NeopleRequestFailure, cancelled: boolean, errorStatus?: number) {
        finish(failureResult(error, cancelled, errorStatus))
      },
      reject(error: NeopleRequestFailure, cancelled: boolean) {
        const { rejected } = recordWait()
        const reason = rejectionReason(error, cancelled)
        rejected[reason] = (rejected[reason] ?? 0) + 1
      }
    }
  }

  return {
    forFeature(feature: NeopleFeature) {
      if (!FEATURES.includes(feature)) {
        throw new TypeError('Unknown Neople feature')
      }

      return {
        recordCall: calls.record,
        observe: (operation: NeopleOperation) => observe(feature, operation)
      }
    },
    stop() {
      clearInterval(timer)
      calls.stop()
      rotate(Date.now())
      flush()
      current = createSecond(current.second, 0)
    }
  }
}

export type NeopleRequestLog = ReturnType<typeof startNeopleRequestLog>
export type NeopleRequestLogging = ReturnType<NeopleRequestLog['forFeature']>
