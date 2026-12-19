import { LRUCache } from 'lru-cache'
import {
  CHARACTER_CACHE_TTL_MS,
  type CharacterIdentity,
  type FetchedCharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import type {
  NeopleStage,
  NeopleStageTimings,
  RecordNeopleStage
} from '@dfragon/server-core/application/character-detail/index.js'

export const CHARACTER_REFRESH_MIN_INTERVAL_MS = 60 * 1000
// One character keeps about 35KB of raw sections plus the detail service's stored response (about 150KB), so
// 1,000 characters stay near 185MB. A 2026-10-30 production load test (#870) held
// RSS near 300MB with this cache full, against a container limit the operator reports as about 4GB.
const CHARACTER_CACHE_MAX_CHARACTERS = 1_000

export type FetchCharacter = (
  identity: CharacterIdentity,
  signal: AbortSignal,
  recordStage: RecordNeopleStage
) => Promise<FetchedCharacterPayloads>

export type ReadStoredPayloads = (
  identity: CharacterIdentity
) => Promise<FetchedCharacterPayloads | null>

interface CachedCharacter {
  character: FetchedCharacterPayloads
  source: 'live' | 'stored'
}

export type LoadCharacter = (
  identity: CharacterIdentity,
  signal: AbortSignal,
  timings: NeopleStageTimings
) => Promise<CachedCharacter>

interface SharedFetch {
  controller: AbortController
  promise: Promise<CachedCharacter>
  waiters: number
  settled: boolean
  stages: Map<NeopleStage, number>
  timings: Set<NeopleStageTimings>
}

// lru-cache's fetchMethod reports Neople stages only to the first caller and cancels a shared
// fetch only through delete(), which would also drop the value a failed refresh must keep.
export function createCharacterCache(
  fetchCharacter: FetchCharacter,
  readFreshStoredPayloads?: ReadStoredPayloads
) {
  const fetched = new LRUCache<string, CachedCharacter>({
    max: CHARACTER_CACHE_MAX_CHARACTERS,
    ttl: CHARACTER_CACHE_TTL_MS
  })
  const inFlight = new Map<string, SharedFetch>()
  const pending = new Set<SharedFetch>()
  let closed = false

  const start = (key: string, identity: CharacterIdentity): SharedFetch => {
    const controller = new AbortController()
    const stages = new Map<NeopleStage, number>()
    const stageTimings = new Set<NeopleStageTimings>()
    const recordStage: RecordNeopleStage = (stage, durationMs) => {
      stages.set(stage, durationMs)
      for (const waiter of stageTimings) {
        waiter.record(stage, durationMs)
      }
    }
    const sharedFetch: SharedFetch = {
      controller,
      promise: Promise.resolve()
        .then(() => fetchCharacter(identity, controller.signal, recordStage))
        .then((character) => {
          // A fetch abandoned by every waiter or by shutdown must not overwrite the cache late.
          controller.signal.throwIfAborted()
          const cached = { character, source: 'live' } as const
          fetched.set(key, cached)

          return cached
        }),
      waiters: 0,
      settled: false,
      stages,
      timings: stageTimings
    }
    inFlight.set(key, sharedFetch)
    pending.add(sharedFetch)
    sharedFetch.promise
      .finally(() => {
        sharedFetch.settled = true
        if (inFlight.get(key) === sharedFetch) {
          inFlight.delete(key)
        }
        pending.delete(sharedFetch)
      })
      .catch(() => undefined)

    return sharedFetch
  }

  // One process shares overlapping fetches; a caller disconnect must not cancel other callers.
  const join = async (
    identity: CharacterIdentity,
    signal: AbortSignal,
    timings: NeopleStageTimings
  ): Promise<CachedCharacter> => {
    const key = cacheKey(identity)
    let sharedFetch = inFlight.get(key)
    if (!sharedFetch || sharedFetch.controller.signal.aborted) {
      sharedFetch = start(key, identity)
    } else {
      timings.markShared()
    }
    const shared = sharedFetch
    shared.waiters++
    // A caller that joins late still reports the stages that finished before it arrived.
    for (const [stage, durationMs] of shared.stages) {
      timings.record(stage, durationMs)
    }
    shared.timings.add(timings)
    let cancel: () => void = () => undefined
    try {
      return await new Promise<CachedCharacter>((resolve, reject) => {
        cancel = () => reject(new Error('Character fetch canceled'))
        signal.addEventListener('abort', cancel, { once: true })
        shared.promise.then(resolve, reject)
        if (signal.aborted) {
          cancel()
        }
      })
    } finally {
      signal.removeEventListener('abort', cancel)
      shared.timings.delete(timings)
      shared.waiters--
      if (shared.waiters === 0 && !shared.settled) {
        shared.controller.abort()
      }
    }
  }

  const ensureOpen = (signal: AbortSignal) => {
    signal.throwIfAborted()
    if (closed) {
      throw new Error('Character cache closed')
    }
  }

  const get: LoadCharacter = async (identity, signal, timings) => {
    ensureOpen(signal)
    const key = cacheKey(identity)
    const cached = fetched.get(key)
    if (cached !== undefined) {
      return cached
    }

    if (readFreshStoredPayloads === undefined || inFlight.has(key)) {
      return join(identity, signal, timings)
    }

    // DB 읽기가 실패하면 일반 조회의 Neople 응답을 그대로 사용한다.
    const character = await readFreshStoredPayloads(identity).catch(() => null)
    ensureOpen(signal)

    // DB를 읽던 중 갱신한 캐시나 진행 중인 조회를 덮어쓰지 않는다.
    const current = fetched.get(key)
    if (current !== undefined) {
      return current
    }

    if (character === null || inFlight.has(key)) {
      return join(identity, signal, timings)
    }

    const ttl = character.fetchedAt.getTime() + CHARACTER_CACHE_TTL_MS - Date.now()
    if (ttl <= 0) {
      return join(identity, signal, timings)
    }
    const stored = { character, source: 'stored' } as const
    fetched.set(key, stored, { ttl })

    return stored
  }

  // A failed refresh leaves the previous entry untouched because only a successful fetch writes it.
  const refresh: LoadCharacter = async (identity, signal, timings) => {
    ensureOpen(signal)
    const cached = fetched.get(cacheKey(identity))
    if (
      cached?.source === 'live' &&
      Date.now() - cached.character.fetchedAt.getTime() < CHARACTER_REFRESH_MIN_INTERVAL_MS
    ) {
      return cached
    }

    return join(identity, signal, timings)
  }

  return {
    get,
    refresh,
    async close() {
      closed = true
      const fetches = [...pending]
      for (const sharedFetch of fetches) {
        sharedFetch.controller.abort()
      }
      await Promise.allSettled(fetches.map((sharedFetch) => sharedFetch.promise))
    }
  }
}

function cacheKey(identity: CharacterIdentity): string {
  return JSON.stringify([identity.serverId, identity.characterId])
}
