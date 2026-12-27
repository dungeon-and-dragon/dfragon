import { addAbortListener } from 'node:events'
import timers from 'node:timers/promises'
import { NeopleRequestFailure, isNeopleKeyRejected } from './failure.js'
import {
  type NeopleSignalJournal,
  type NeopleStopSignal,
  type StopReason,
  createStopSignals
} from './stop-signals.js'
import type { NeopleMaintenanceGuard } from './transport.js'

type Grant =
  | { decision: 'granted'; token: string }
  | { decision: 'wait'; waitMs: number }
  | { decision: 'keyRejected' | 'rateLimited' }

type StopInput = { status: number; code?: never } | { code: string; status?: never }
type LeaseEvent = 'confirm' | 'dispatched' | 'release'

export interface NeopleBudgetStore {
  acquire(): Promise<Grant>
  report(signal: NeopleStopSignal): Promise<boolean>
  record(token: string, event: LeaseEvent): Promise<boolean>
}

// DB의 30초 lease에서 ky 헤더와 본문 timeout(각 10초)을 빼고도 여유를 둔다.
const MAX_GRANT_AGE_MS = 5000

function unavailable() {
  return new NeopleRequestFailure('unavailable', { blockedBy: 'coordination' })
}

function stopReason(upstream: StopInput): StopReason | undefined {
  if (isNeopleKeyRejected(upstream)) {
    return 'keyRejected'
  }

  if (upstream.status === 429 || upstream.code === 'API002') {
    return 'rateLimited'
  }
}

export function createNeopleBudget(store: NeopleBudgetStore, journal?: NeopleSignalJournal) {
  const signals = createStopSignals((signal) => store.report(signal), journal)
  const writes = new Set<Promise<unknown>>()
  let pending = Promise.resolve()

  async function trackWrite<T>(task: Promise<T>): Promise<T> {
    writes.add(task)

    try {
      return await task
    } finally {
      writes.delete(task)
    }
  }

  async function record(token: string, event: LeaseEvent) {
    try {
      return await store.record(token, event)
    } catch {
      return false
    }
  }

  function lease(token: string, before: number) {
    let dispatched: Promise<boolean> | undefined
    const reports: ReturnType<typeof signals.enqueue>[] = []

    async function releaseLease() {
      const deliveries = await Promise.all(reports)
      const unreported = deliveries.some((delivery) => !delivery.reported)
      // 중단 보고가 먼저 실패해도 DB 연결을 닫기 전에 전송 시작 기록을 마쳐야 한다.
      const recorded = await dispatched

      if (unreported || recorded === false) {
        return
      }

      await record(token, 'release')
    }

    return {
      async confirm() {
        if (signals.blocked() || performance.now() - before >= MAX_GRANT_AGE_MS) {
          throw unavailable()
        }

        const confirmed = await trackWrite(record(token, 'confirm'))

        if (!confirmed || signals.blocked() || performance.now() - before >= MAX_GRANT_AGE_MS) {
          throw unavailable()
        }
      },
      dispatched() {
        dispatched = trackWrite(record(token, 'dispatched'))
      },
      observe(upstream: StopInput) {
        const reason = stopReason(upstream)

        if (reason) {
          reports.push(signals.enqueue(reason))
        }
      },
      release() {
        // 전송 기록을 기다린 뒤 시작하는 반환 쿼리까지 한 작업으로 추적한다.
        return trackWrite(releaseLease())
      }
    }
  }

  async function requestGrant() {
    try {
      return await store.acquire()
    } catch {
      throw unavailable()
    }
  }

  async function acquire(signal: AbortSignal, maintenance?: NeopleMaintenanceGuard) {
    for (;;) {
      signal.throwIfAborted()

      if (signals.blocked()) {
        await signals.flush()

        if (signals.blocked()) {
          throw unavailable()
        }

        signal.throwIfAborted()
      }

      if (maintenance?.isBlocked()) {
        throw new NeopleRequestFailure('unavailable', { blockedBy: 'maintenance' })
      }

      const before = performance.now()
      const grant = await requestGrant()

      if (grant.decision === 'wait') {
        await timers.setTimeout(grant.waitMs, undefined, { signal })
        continue
      }

      if (grant.decision !== 'granted') {
        throw new NeopleRequestFailure('unavailable', { keyUnavailable: true })
      }

      const { token } = grant

      try {
        signal.throwIfAborted()
        await maintenance?.refresh()

        signal.throwIfAborted()

        return lease(token, before)
      } catch (error) {
        await record(token, 'release')

        throw error
      }
    }
  }

  return {
    async close() {
      await signals.close()
      // ky의 timeout보다 늦게 끝나는 허가 조회가 취소된 lease를 반환할 때까지 기다린다.
      await pending

      // 전송 시작 기록을 기다리는 동안 응답이 끝나 반환 작업이 추가될 수 있다.
      while (writes.size > 0) {
        await Promise.allSettled(writes)
      }
    },
    acquire(signal: AbortSignal, maintenance?: NeopleMaintenanceGuard) {
      // 같은 프로세스의 대기자마다 DB를 조회하지 않고 맨 앞 요청만 허가를 기다린다.
      return new Promise<ReturnType<typeof lease>>((resolve, reject) => {
        const cancellation = addAbortListener(signal, () => reject(signal.reason))
        pending = pending.then(async () => {
          cancellation[Symbol.dispose]()

          try {
            resolve(await acquire(signal, maintenance))
          } catch (error) {
            reject(error)
          }
        })
      })
    }
  }
}

export type NeopleBudget = ReturnType<typeof createNeopleBudget>
