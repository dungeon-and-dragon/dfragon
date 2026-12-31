import { LRUCache } from 'lru-cache'
import { chunk } from 'remeda'
import type { FetchCharacterSection } from '@dfragon/server-core/application/character-detail/ports.js'
import {
  characterDetailSections,
  type CharacterDetailSection,
  type CharacterIdentity,
  type CharacterPayload,
  type CharacterPayloads,
  type FetchedCharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import { characterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { cacheKey, CHARACTER_REFRESH_MIN_INTERVAL_MS } from './character-cache.js'
import { createSharedFetch } from '#application/shared-fetch.js'

const WARNING_CACHE_MAX_CHARACTERS = 1_000
const FULL_SECTION_CONCURRENCY = 2
const fullSectionBatches = chunk(
  characterDetailSections.filter((section) => section !== 'basic'),
  FULL_SECTION_CONCURRENCY
)

type SharedSection = ReturnType<typeof createSharedFetch<CharacterPayload>>

interface WarningSections {
  fetchedAt: Date
  sections: Map<CharacterDetailSection, SharedSection>
}

export function createWarningSectionCache(fetchSection: FetchCharacterSection) {
  const characters = new LRUCache<string, WarningSections>({ max: WARNING_CACHE_MAX_CHARACTERS })
  const pending = new Set<SharedSection>()

  function source(identity: CharacterIdentity, signal: AbortSignal) {
    signal.throwIfAborted()
    const key = cacheKey(identity)
    const recent = characters.get(key)
    const now = new Date()
    let cached = recent
    if (
      cached === undefined ||
      cached.sections.get('equipment')?.controller.signal.aborted ||
      now.getTime() - cached.fetchedAt.getTime() >= CHARACTER_REFRESH_MIN_INTERVAL_MS
    ) {
      cached = { fetchedAt: now, sections: new Map() }
      characters.set(key, cached)
    }

    const { fetchedAt, sections } = cached
    const loads = new Map<CharacterDetailSection, Promise<CharacterPayload>>()
    const loadSection = async (section: CharacterDetailSection) => {
      try {
        signal.throwIfAborted()
        let shared = sections.get(section)
        if (shared === undefined || shared.controller.signal.aborted) {
          const started = createSharedFetch(async (fetchSignal) => {
            fetchSignal.throwIfAborted()
            const payload = await fetchSection(identity, section, fetchSignal)
            fetchSignal.throwIfAborted()

            return payload
          })
          sections.set(section, started)
          pending.add(started)
          started.promise
            .catch(() => {
              if (sections.get(section) !== started) {
                return
              }

              sections.delete(section)

              if (section === 'equipment' && characters.peek(key) === cached) {
                characters.delete(key)
              }
            })
            .finally(() => pending.delete(started))
          shared = started
        }

        return await shared.wait(signal)
      } catch (error) {
        throw characterDetailFailure(error)
      }
    }
    const load = (section: CharacterDetailSection) => {
      const previous = loads.get(section)
      if (previous !== undefined) {
        return previous
      }

      const loading = loadSection(section)
      loads.set(section, loading)

      return loading
    }

    return {
      fetchedAt,
      adventureObservedAt: fetchedAt,
      load,
      async loadAll(): Promise<FetchedCharacterPayloads> {
        const payloads = { basic: await load('basic') } as CharacterPayloads
        for (const batch of fullSectionBatches) {
          const results = await Promise.allSettled(
            batch.map(async (section) => {
              payloads[section] = await load(section)
            })
          )
          const failed = results.find((result) => result.status === 'rejected')
          if (failed !== undefined) {
            throw failed.reason
          }
        }

        return { payloads, fetchedAt }
      }
    }
  }

  return {
    source,
    async close() {
      const fetches = [...pending]
      for (const shared of fetches) {
        shared.controller.abort()
      }
      await Promise.allSettled(fetches.map(({ promise }) => promise))
    }
  }
}
