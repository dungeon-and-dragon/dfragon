import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { type WornEpicSouls, wornEpicSouls } from './worn-epic-souls.js'

const EQUIPMENT_REFRESH_MIN_INTERVAL_MS = 60 * 1000

interface StoredEquipment {
  equipment: CharacterPayload
  fetchedAt: Date
}

export interface EpicSoulRecoveryDependencies {
  read: (identity: CharacterIdentity) => Promise<StoredEquipment | null>
  save: (identity: CharacterIdentity, equipment: CharacterPayload, fetchedAt: Date) => Promise<void>
  fetch: (identity: CharacterIdentity, signal: AbortSignal) => Promise<CharacterPayload>
}

export class EpicSoulRecoveryService {
  private readonly shutdown = new AbortController()
  private readonly inFlight = new Map<string, Promise<WornEpicSouls>>()

  constructor(private readonly ports: EpicSoulRecoveryDependencies) {}

  async get(identity: CharacterIdentity): Promise<WornEpicSouls | null> {
    const stored = await this.ports.read(identity)
    if (stored === null) {
      return null
    }

    return wornEpicSouls(stored.equipment)
  }

  async refresh(identity: CharacterIdentity, requestSignal: AbortSignal): Promise<WornEpicSouls> {
    requestSignal.throwIfAborted()
    const signal = this.shutdown.signal
    signal.throwIfAborted()
    const key = JSON.stringify([identity.serverId, identity.characterId])
    const existing = this.inFlight.get(key)
    if (existing !== undefined) {
      return existing
    }

    // 갱신 중 요청 하나가 끊겨도 같은 갱신을 기다리는 요청과 저장은 계속한다.
    const refresh = this.fetchAndSave(identity, signal).finally(() => this.inFlight.delete(key))
    this.inFlight.set(key, refresh)

    return refresh
  }

  async close(): Promise<void> {
    this.shutdown.abort()
    await Promise.allSettled(this.inFlight.values())
  }

  private async fetchAndSave(
    identity: CharacterIdentity,
    signal: AbortSignal
  ): Promise<WornEpicSouls> {
    const stored = await this.ports.read(identity)
    signal.throwIfAborted()
    if (
      stored !== null &&
      Date.now() - stored.fetchedAt.getTime() < EQUIPMENT_REFRESH_MIN_INTERVAL_MS
    ) {
      return wornEpicSouls(stored.equipment)
    }

    const equipment = await this.ports.fetch(identity, signal)
    signal.throwIfAborted()
    const fetchedAt = new Date()
    const souls = wornEpicSouls(equipment)
    await this.ports.save(identity, equipment, fetchedAt)

    return souls
  }
}
