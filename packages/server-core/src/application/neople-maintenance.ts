import type { NeopleMaintenanceGuard } from '@dfragon/neople'

const SYNC_INTERVAL_MS = 5000
// 종료 시각을 모르는 긴급점검은 공지 확인 job의 한 주기 동안 막고, 이후에는 확인한 일정을 따른다.
const EMERGENCY_DURATION_MS = 10 * 60 * 1000

interface MaintenanceState {
  windows: readonly { startsAt: Date; endsAt: Date }[]
  observedAt?: Date
}

export interface MaintenanceStore {
  read(now: Date): Promise<MaintenanceState>
  report(observedAt: Date): Promise<void>
}

export class NeopleMaintenance implements NeopleMaintenanceGuard {
  #windows: MaintenanceState['windows'] = []
  #blockedUntil = 0
  #nextSync = 0
  #readFailed = false
  #reading?: Promise<void>
  #reporting?: Promise<void>

  constructor(
    readonly store?: MaintenanceStore,
    readonly now: () => number = Date.now
  ) {}

  refresh() {
    const now = this.now()

    if (!this.store || now < this.#blockedUntil || now < this.#nextSync) {
      return
    }

    this.#reading ??= this.#load(this.store, now).finally(() => {
      this.#reading = undefined
    })

    return this.#reading
  }

  async #load(store: MaintenanceStore, now: number) {
    try {
      const { windows, observedAt } = await store.read(new Date(now))
      this.#windows = windows
      this.#readFailed = false

      if (observedAt) {
        this.#blockedUntil = Math.max(
          this.#blockedUntil,
          observedAt.getTime() + EMERGENCY_DURATION_MS
        )
      }
    } catch {
      // 첫 조회나 갱신에 실패하면 다음 동기화까지 외부 호출을 열지 않는다.
      this.#readFailed = true
    }

    // 종료 직전의 연장 공지를 놓치지 않도록 차단을 풀기 전에 일정을 다시 읽는다.
    this.#nextSync = now + SYNC_INTERVAL_MS

    if (this.#blockedUntil > now) {
      this.#nextSync = Math.min(this.#nextSync, this.#blockedUntil)
    }

    for (const { endsAt } of this.#windows) {
      if (endsAt.getTime() > now) {
        this.#nextSync = Math.min(this.#nextSync, endsAt.getTime())
      }
    }
  }

  isBlocked() {
    const now = this.now()

    return (
      this.#readFailed ||
      now < this.#blockedUntil ||
      this.#windows.some(
        ({ startsAt, endsAt }) => startsAt.getTime() <= now && now < endsAt.getTime()
      )
    )
  }

  observeMaintenance() {
    const now = this.now()

    if (now < this.#blockedUntil) {
      return
    }

    this.#blockedUntil = now + EMERGENCY_DURATION_MS
    // 동시에 보낸 요청이 같은 코드를 받아도 공지 확인은 한 번만 요청한다.
    this.#reporting = this.store?.report(new Date(now)).catch(() => {
      // 공유에 실패해도 현재 프로세스의 차단과 원래 unavailable 응답은 유지한다.
    })
  }

  async close() {
    await Promise.all([this.#reading, this.#reporting])
  }
}
