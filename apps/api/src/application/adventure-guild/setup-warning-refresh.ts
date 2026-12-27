import PQueue from 'p-queue'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterSetupWarningChecks } from './check-setup-warnings.js'
import type { AdventureSetupWarningRefreshDependencies } from './ports.js'

const SETUP_WARNING_REFRESH_CONCURRENCY = 4
const SETUP_WARNING_REFRESH_TIMEOUT_MS = 60_000

export class AdventureSetupWarningRefresh {
  private readonly queue = new PQueue({ concurrency: SETUP_WARNING_REFRESH_CONCURRENCY })
  private readonly pending = new Map<bigint, Promise<unknown>>()
  private readonly shutdown = new AbortController()

  constructor(private readonly ports: AdventureSetupWarningRefreshDependencies) {}

  start(adventureId: bigint, characters: readonly CharacterIdentity[]): void {
    const { signal } = this.shutdown
    if (signal.aborted || characters.length === 0 || this.pending.has(adventureId)) {
      return
    }

    const tasks = characters.map((identity) =>
      this.queue
        .add(() => this.refreshCharacter(identity))
        .catch(() => {
          if (!signal.aborted) {
            this.ports.reportFailure('CHARACTER_SETUP_WARNINGS_RECORD_FAILED')
          }
        })
    )
    const batch = Promise.allSettled(tasks).finally(() => this.pending.delete(adventureId))
    this.pending.set(adventureId, batch)
  }

  isPending(adventureId: bigint): boolean {
    return this.pending.has(adventureId)
  }

  async close(): Promise<void> {
    this.shutdown.abort()
    await Promise.all(this.pending.values())
  }

  private async refreshCharacter(identity: CharacterIdentity): Promise<void> {
    this.shutdown.signal.throwIfAborted()
    const signal = AbortSignal.any([
      this.shutdown.signal,
      AbortSignal.timeout(SETUP_WARNING_REFRESH_TIMEOUT_MS)
    ])
    const source = await this.ports.loadWarningSource(identity, signal)
    const { checks, failed } = await new CharacterSetupWarningChecks(
      source,
      this.ports,
      signal
    ).check()
    this.shutdown.signal.throwIfAborted()
    const entries = Object.entries(checks)
    const checked = entries.filter((entry) => entry[1] !== null)
    if (checked.length === 0) {
      this.ports.reportFailure('CHARACTER_SETUP_WARNINGS_RECORD_FAILED')

      return
    }

    await this.ports.recordSetupWarnings({
      ...identity,
      observedAt: source.fetchedAt,
      warnings: checked.flatMap(([, warnings]) => warnings ?? []),
      checkedKinds: checked.map(([kind]) => kind),
      complete: checked.length === entries.length
    })
    if (failed && !this.shutdown.signal.aborted) {
      this.ports.reportFailure('CHARACTER_SETUP_WARNINGS_RECORD_FAILED')
    }
  }
}
