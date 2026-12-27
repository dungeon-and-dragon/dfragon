import { LRUCache } from 'lru-cache'
import { createSharedFetch } from '#application/shared-fetch.js'
import type { CharacterCandidatesResult } from '#domain/character-search/index.js'

export type CandidateSource = 'cache' | 'shared' | 'neople'

const CANDIDATE_CACHE_TTL_MS = 24 * 60 * 60 * 1000
// A row measured about 0.4KB on the heap (2026-10-31) and one name has one row per server, 8 at most in practice, so
// 5,000 names stay near 15MB. Even the 200-row Neople limit would only reach about 350MB.
const CANDIDATE_CACHE_MAX_NAMES = 5_000

type SharedSearch = ReturnType<typeof createSharedFetch<CharacterCandidatesResult>>

export function createCandidateCache() {
  const cached = new LRUCache<string, CharacterCandidatesResult>({
    max: CANDIDATE_CACHE_MAX_NAMES,
    ttl: CANDIDATE_CACHE_TTL_MS
  })
  const inFlight = new Map<string, SharedSearch>()

  return {
    async get(
      characterName: string,
      load: (signal: AbortSignal) => Promise<CharacterCandidatesResult>,
      signal?: AbortSignal
    ): Promise<{ result: CharacterCandidatesResult; source: CandidateSource }> {
      signal?.throwIfAborted()
      const stored = cached.get(characterName)
      if (stored !== undefined) {
        return { result: stored, source: 'cache' }
      }

      const joined = inFlight.get(characterName)
      if (joined && !joined.controller.signal.aborted) {
        const result = await joined.wait(signal)

        return { result, source: 'shared' }
      }

      const started = createSharedFetch(async (sharedSignal) => {
        try {
          const result = await load(sharedSignal)

          if (
            !sharedSignal.aborted &&
            result.rows.length > 0 &&
            inFlight.get(characterName) === started
          ) {
            cached.set(characterName, result)
          }

          return result
        } finally {
          if (inFlight.get(characterName) === started) {
            inFlight.delete(characterName)
          }
        }
      })

      inFlight.set(characterName, started)
      const result = await started.wait(signal)

      return { result, source: 'neople' }
    },
    close() {
      inFlight.clear()
      cached.clear()
    }
  }
}
