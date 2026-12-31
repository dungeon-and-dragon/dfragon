import type { AdventureNameCheck, AdventureNameResult } from '@dfragon/database'
import type {
  CharacterIdentity,
  CharacterPayload
} from '@dfragon/server-core/domain/character-detail/index.js'
import type { AdventureNameChecks } from './ports.js'

const POLL_INTERVAL_MS = 3000

type RecentBasic = (
  identity: CharacterIdentity,
  signal: AbortSignal
) => Promise<{ basic: CharacterPayload; observedAt: Date } | undefined>

export function observedAdventureName(identity: CharacterIdentity, response: CharacterPayload) {
  const { serverId, characterId, adventureName } = response
  if (
    serverId === identity.serverId &&
    characterId === identity.characterId &&
    typeof adventureName === 'string' &&
    adventureName.trim() !== ''
  ) {
    return adventureName
  }
}

async function checkAdventureName(
  check: AdventureNameCheck,
  recentBasic: RecentBasic,
  fetchBasic: AdventureNameChecks['fetchBasic'],
  signal: AbortSignal
): Promise<AdventureNameResult> {
  const { serverId, characterId } = check
  const identity = { serverId, characterId }
  const recent = await recentBasic(identity, signal)
  if (recent !== undefined && recent.observedAt >= check.observedAt) {
    const adventureName = observedAdventureName(identity, recent.basic)
    if (adventureName !== undefined) {
      return { kind: 'observed', adventureName, observedAt: recent.observedAt }
    }
  }
  signal.throwIfAborted()
  const observedAt = new Date()
  const basic = await fetchBasic(identity, signal)
  if (basic === null) {
    return { kind: 'missing' }
  }
  const adventureName = observedAdventureName(identity, basic)
  if (adventureName === undefined) {
    return { kind: 'retry' }
  }

  return { kind: 'observed', adventureName, observedAt }
}

export async function processAdventureNameCheck(
  checks: AdventureNameChecks,
  recentBasic: RecentBasic,
  signal: AbortSignal,
  reportFailure: () => void
) {
  const check = await checks.take()
  if (check === undefined) {
    return false
  }
  const result = await checkAdventureName(check, recentBasic, checks.fetchBasic, signal).catch(
    (): AdventureNameResult => {
      if (!signal.aborted) {
        reportFailure()
      }

      return { kind: 'retry' }
    }
  )
  await checks.finish(check, result)

  return true
}

export function startAdventureNameChecks(
  checks: AdventureNameChecks,
  recentBasic: RecentBasic,
  reportFailure: () => void
) {
  const shutdown = new AbortController()
  const { signal } = shutdown
  let running: Promise<void> | undefined

  async function drain() {
    while (!signal.aborted) {
      if (!(await processAdventureNameCheck(checks, recentBasic, signal, reportFailure))) {
        return
      }
    }
  }

  const timer = setInterval(() => {
    running ??= drain()
      .catch(reportFailure)
      .finally(() => {
        running = undefined
      })
  }, POLL_INTERVAL_MS)
  timer.unref()

  return {
    async close() {
      clearInterval(timer)
      shutdown.abort()
      await running
    }
  }
}
