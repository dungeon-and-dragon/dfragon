import PQueue from 'p-queue'
import type { WarningSource } from '#application/character-detail/index.js'
import { hasValidEquipmentList } from '#application/epic-soul-recovery/index.js'
import type {
  CharacterIdentity,
  CharacterPayload
} from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { observedAdventureName } from './name-check.js'
import { CharacterSetupWarningChecks } from './check-setup-warnings.js'
import type { AdventureSetupWarningRefreshDependencies } from './ports.js'

const SETUP_WARNING_REFRESH_CONCURRENCY = 4
const SETUP_WARNING_REFRESH_TIMEOUT_MS = 60_000
const characterKey = ({ serverId, characterId }: CharacterIdentity) => `${serverId}/${characterId}`

export class AdventureSetupWarningRefresh {
  private readonly queue = new PQueue({ concurrency: SETUP_WARNING_REFRESH_CONCURRENCY })
  private readonly pending = new Map<bigint, Map<string, Promise<void>>>()
  private readonly ownedBatches = new Set<bigint>()
  private readonly shutdown = new AbortController()

  constructor(private readonly ports: AdventureSetupWarningRefreshDependencies) {}

  start(
    adventureId: bigint,
    characters: readonly CharacterIdentity[],
    scope: 'owned' | 'public' = 'owned'
  ): void {
    const { signal } = this.shutdown
    if (
      signal.aborted ||
      characters.length === 0 ||
      (scope === 'owned' && this.ownedBatches.has(adventureId))
    ) {
      return
    }
    const pending = this.pending.get(adventureId) ?? new Map<string, Promise<void>>()
    this.pending.set(adventureId, pending)

    const tasks = characters.map((identity) => {
      const key = characterKey(identity)
      const existing = pending.get(key)
      if (existing !== undefined) {
        return existing
      }
      const task = this.queue
        .add(() => this.refreshCharacter(identity))
        .catch(() => {
          if (!signal.aborted) {
            this.ports.reportFailure('CHARACTER_SETUP_WARNINGS_RECORD_FAILED')
          }
        })
        .finally(() => {
          pending.delete(key)
          if (pending.size === 0) {
            this.pending.delete(adventureId)
          }
        })
      pending.set(key, task)

      return task
    })

    if (scope === 'owned') {
      this.ownedBatches.add(adventureId)
    }
    Promise.allSettled(tasks).then(() => {
      if (scope === 'owned') {
        this.ownedBatches.delete(adventureId)
      }
    })
  }

  isPending(adventureId: bigint, characters?: readonly CharacterIdentity[]): boolean {
    const pending = this.pending.get(adventureId)

    return (
      pending !== undefined &&
      (characters === undefined ||
        characters.some((identity) => pending.has(characterKey(identity))))
    )
  }

  async close(): Promise<void> {
    this.shutdown.abort()
    await Promise.allSettled([...this.pending.values()].flatMap((pending) => [...pending.values()]))
  }

  private async refreshCharacter(identity: CharacterIdentity): Promise<void> {
    this.shutdown.signal.throwIfAborted()
    const signal = AbortSignal.any([
      this.shutdown.signal,
      AbortSignal.timeout(SETUP_WARNING_REFRESH_TIMEOUT_MS)
    ])
    const source = await this.ports.loadWarningSource(identity, signal)
    const equipment = await source.load('equipment')
    const name = observedAdventureName(identity, equipment)
    const [warnings, equipmentSave, nameSave] = await Promise.allSettled([
      this.recordSetupWarnings(identity, source, equipment, signal),
      this.saveEquipment(identity, equipment, source.fetchedAt),
      name !== undefined
        ? this.ports.recordAdventureName?.(identity, name, source.adventureObservedAt)
        : undefined
    ])

    if (nameSave.status === 'rejected' && !this.shutdown.signal.aborted) {
      this.ports.reportFailure('ADVENTURE_NAME_CHECK_FAILED')
    }

    if (equipmentSave.status === 'rejected' && !this.shutdown.signal.aborted) {
      this.ports.reportFailure('CHARACTER_EPIC_SOUL_EQUIPMENT_RECORD_FAILED')
    }

    if (warnings.status === 'rejected') {
      throw warnings.reason
    }
  }

  private async recordSetupWarnings(
    identity: CharacterIdentity,
    source: WarningSource,
    equipment: CharacterPayload,
    signal: AbortSignal
  ): Promise<void> {
    const { checks, failed } = await new CharacterSetupWarningChecks(
      source,
      this.ports,
      signal
    ).check(equipment)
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

  private async saveEquipment(
    identity: CharacterIdentity,
    equipment: CharacterPayload,
    fetchedAt: Date
  ): Promise<void> {
    if (this.ports.saveEquipment === undefined) {
      return
    }

    this.shutdown.signal.throwIfAborted()

    if (!hasValidEquipmentList(equipment)) {
      throw new CharacterDetailFailure('api')
    }

    await this.ports.saveEquipment(identity, equipment, fetchedAt)
  }
}
