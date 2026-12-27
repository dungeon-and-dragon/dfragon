import { addAbortListener } from 'node:events'
import timers from 'node:timers/promises'
import {
  NeopleRequestFailure,
  type NeopleUpstreamResponse,
  isNeopleKeyRejected
} from './failure.js'
import type { NeopleMaintenanceGuard } from './transport.js'

type Grant =
  | { decision: 'granted'; token: string }
  | { decision: 'wait'; waitMs: number }
  | { decision: 'keyRejected' | 'rateLimited' }

type StopReason = 'keyRejected' | 'rateLimited'
type LeaseEvent = StopReason | 'confirm' | 'started' | 'release'

export interface NeopleBudgetStore {
  acquire(): Promise<Grant>
  record(token: string, event: LeaseEvent): Promise<boolean>
}

// DB의 30초 lease에서 ky 헤더와 본문 timeout(각 10초)을 빼고도 여유를 둔다.
const MAX_GRANT_AGE_MS = 5000

function unavailable() {
  return new NeopleRequestFailure('unavailable', { blockedBy: 'coordination' })
}

function stopReason(upstream: NeopleUpstreamResponse): StopReason | undefined {
  if (isNeopleKeyRejected(upstream)) {
    return 'keyRejected'
  }

  if (upstream.status === 429 || upstream.code === 'API002') {
    return 'rateLimited'
  }
}

export function createNeopleBudget(store: NeopleBudgetStore) {
  let pending = Promise.resolve()
  let signalLost = false

  async function record(token: string, event: LeaseEvent) {
    try {
      return await store.record(token, event)
    } catch {
      return false
    }
  }

  function lease(token: string) {
    let started: Promise<boolean> | undefined
    const signals = new Map<StopReason, Promise<boolean>>()

    return {
      started() {
        started = record(token, 'started')
      },
      observe(upstream: NeopleUpstreamResponse) {
        const reason = stopReason(upstream)

        if (reason && !signals.has(reason)) {
          const saved = record(token, reason).then((ok) => {
            if (!ok) {
              signalLost = true
            }

            return ok
          })

          signals.set(reason, saved)
        }
      },
      async release() {
        const saved = await Promise.all(signals.values())

        // 시작 확인을 잃었으면 다음 시작 시각을 알 수 없어 DB가 만료시킬 때까지 남긴다.
        if (saved.includes(false) || (started && !(await started))) {
          return
        }

        await record(token, 'release')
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

      if (signalLost) {
        throw unavailable()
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

        if (!(await record(token, 'confirm'))) {
          throw unavailable()
        }

        signal.throwIfAborted()

        if (signalLost || performance.now() - before >= MAX_GRANT_AGE_MS) {
          throw unavailable()
        }

        return lease(token)
      } catch (error) {
        await record(token, 'release')

        throw error
      }
    }
  }

  return {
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
