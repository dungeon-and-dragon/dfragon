import { isNonblankString } from '@dfragon/lib/utils/shape-check'
import { CHARACTER_ID_PATTERN } from '@dfragon/server-core/domain/character-identity.js'
import { NEOPLE_SERVER_NAMES } from '@dfragon/server-core/domain/neople-servers.js'
import { LRUCache } from 'lru-cache'
import { z } from 'zod'
import { createSharedFetch } from '#application/shared-fetch.js'
import type { CharacterSearchRow } from '#domain/character-search/index.js'
import type { CharacterCandidateCacheStore } from './repository.js'

export type CandidateSource = 'cache' | 'shared' | 'neople'

const CANDIDATE_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const EMPTY_CANDIDATE_CACHE_TTL_MS = 5 * 60 * 1000
// A row measured about 0.4KB on the heap (2026-10-31) and one name has one row per server, 8 at most in practice, so
// 5,000 names stay near 15MB. Even the 200-row Neople limit would only reach about 350MB.
const CANDIDATE_CACHE_MAX_NAMES = 5_000

const storedJobName = z.string().refine(isNonblankString).nullable()
const storedCandidatesSchema = z.array(
  z.object({
    characterId: z.string().regex(CHARACTER_ID_PATTERN),
    characterName: z.string(),
    serverId: z.string(),
    serverName: z.string(),
    fame: z.number().nullable(),
    jobName: storedJobName,
    jobGrowName: storedJobName
  })
)

type CandidateCacheEntry = { rows: CharacterSearchRow[]; expiresAt: number }
type LoadedCandidates = { rows: CharacterSearchRow[]; source: 'cache' | 'neople' }
type SharedSearch = ReturnType<typeof createSharedFetch<LoadedCandidates>>

async function readStoredCandidates(
  store: CharacterCandidateCacheStore | undefined,
  characterName: string
): Promise<CandidateCacheEntry | null> {
  const stored = await store?.read(characterName, new Date()).catch(() => null)
  if (stored == null) {
    return null
  }

  const parsed = storedCandidatesSchema.safeParse(stored.candidates)
  const expiresAt = stored.expiresAt.getTime()
  if (
    !(expiresAt > Date.now()) ||
    !parsed.success ||
    parsed.data.some(
      (row) =>
        row.characterName !== characterName ||
        NEOPLE_SERVER_NAMES.get(row.serverId) !== row.serverName
    )
  ) {
    return null
  }

  return { rows: parsed.data, expiresAt }
}

export function createCandidateCache(store?: CharacterCandidateCacheStore) {
  const cached = new LRUCache<string, CandidateCacheEntry>({ max: CANDIDATE_CACHE_MAX_NAMES })
  const inFlight = new Map<string, SharedSearch>()

  function remember(characterName: string, entry: CandidateCacheEntry) {
    const ttl = entry.expiresAt - Date.now()
    if (ttl > 0) {
      cached.set(characterName, entry, { ttl })
    }
  }

  return {
    async get(
      characterName: string,
      load: (signal: AbortSignal) => Promise<CharacterSearchRow[]>,
      signal?: AbortSignal
    ): Promise<{ rows: CharacterSearchRow[]; source: CandidateSource }> {
      signal?.throwIfAborted()
      const stored = cached.get(characterName)
      if (stored !== undefined && stored.expiresAt > Date.now()) {
        return { rows: stored.rows, source: 'cache' }
      }

      const joined = inFlight.get(characterName)
      if (joined && !joined.controller.signal.aborted) {
        const { rows, source } = await joined.wait(signal)
        const joinedSource = source === 'neople' ? 'shared' : source

        return { rows, source: joinedSource }
      }

      const started: SharedSearch = createSharedFetch(async (sharedSignal) => {
        try {
          sharedSignal.throwIfAborted()
          const fromDatabase = await readStoredCandidates(store, characterName)
          sharedSignal.throwIfAborted()
          if (fromDatabase !== null) {
            if (inFlight.get(characterName) === started) {
              remember(characterName, fromDatabase)
            }

            return { rows: fromDatabase.rows, source: 'cache' }
          }

          // 응답이 늦게 끝나더라도 더 늦게 시작한 조회의 값을 덮지 않도록 요청 시작 시각을 쓴다.
          const fetchedAt = new Date()
          const rows = await load(sharedSignal)
          sharedSignal.throwIfAborted()
          if (inFlight.get(characterName) === started) {
            const ttl = rows.length === 0 ? EMPTY_CANDIDATE_CACHE_TTL_MS : CANDIDATE_CACHE_TTL_MS
            const expiresAt = fetchedAt.getTime() + ttl
            const written = await store
              ?.write(
                characterName,
                { candidates: rows, fetchedAt, expiresAt: new Date(expiresAt) },
                sharedSignal
              )
              .catch(() => undefined)
            sharedSignal.throwIfAborted()
            if (written !== false && inFlight.get(characterName) === started) {
              remember(characterName, { rows, expiresAt })
            }
          }

          return { rows, source: 'neople' }
        } finally {
          if (inFlight.get(characterName) === started) {
            inFlight.delete(characterName)
          }
        }
      })

      inFlight.set(characterName, started)

      return started.wait(signal)
    },
    close() {
      inFlight.clear()
      cached.clear()
    }
  }
}
