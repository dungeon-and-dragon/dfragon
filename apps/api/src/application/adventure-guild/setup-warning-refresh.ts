import PQueue from 'p-queue'
import { calculateSetupWarnings } from '@dfragon/server-core/application/character-detail/index.js'
import { cardScoreCalculator } from '@dfragon/server-core/domain/character-card/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-detail/index.js'
import { toScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import type { AdventureSetupWarningRefreshDependencies } from './ports.js'

const SETUP_WARNING_REFRESH_CONCURRENCY = 8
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
    const { payloads, role, items, fetchedAt, missingItems } = await this.ports.loadScoreSource(
      identity,
      signal
    )
    signal.throwIfAborted()
    const input = toScoreEngineInput(payloads, items)
    const result = missingItems
      ? null
      : await this.ports.calculateScore(input, cardScoreCalculator(role), signal)
    signal.throwIfAborted()
    const setup = await calculateSetupWarnings(
      { input, result, score: null, missingItems },
      (replacement, calculator) => this.ports.calculateScore(replacement, calculator, signal)
    )
    // 교체 계산에서 시간이 초과돼도 이미 판정한 경고는 저장한다.
    this.shutdown.signal.throwIfAborted()
    await this.ports.recordSetupWarnings({ ...identity, observedAt: fetchedAt, ...setup })
  }
}
