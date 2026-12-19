const UNAVAILABLE_SKIP_ATTEMPTS = 3

export const UNAVAILABLE_PAUSE_MS = 60_000
export const UNAVAILABLE_RETRY_DELAYS_MS = [
  UNAVAILABLE_PAUSE_MS,
  2 * UNAVAILABLE_PAUSE_MS,
  4 * UNAVAILABLE_PAUSE_MS
] as const

export class NeopleGroupRetryExhausted extends Error {
  readonly code = 'NEOPLE_GROUP_RETRY_EXHAUSTED'

  constructor() {
    super('Neople group retry limit reached')
    this.name = 'NeopleGroupRetryExhausted'
  }
}

export type UnavailableAttempt<Result> = {
  attempted: number
  unavailable: readonly Result[]
  paused: boolean
}

export type GroupRetry<Result> = {
  isUnavailable: (result: Result) => boolean
  isKeyUnavailable?: () => boolean
  pause: (ms: number) => Promise<void>
  onUnavailable: (attempt: UnavailableAttempt<Result>) => void
}

export async function fetchGroupWithRetry<Target, Result>(
  group: readonly Target[],
  fetchGroup: (targets: readonly Target[]) => Promise<readonly Result[]>,
  { isUnavailable, isKeyUnavailable, pause, onUnavailable }: GroupRetry<Result>
): Promise<Result[]> {
  const results = new Map<number, Result>()
  const attempts = new Map<number, number>()
  let pending = group.map((_, index) => index)
  let groupFailures = 0

  while (pending.length > 0) {
    const fetched = await fetchGroup(pending.map((index) => group[index]!))

    for (const [position, index] of pending.entries()) {
      results.set(index, fetched[position]!)
    }

    const unavailable = pending.filter((index) => isUnavailable(results.get(index)!))

    if (unavailable.length === 0) {
      break
    }

    const unavailableResults = unavailable.map((index) => results.get(index)!)
    const attempt = { attempted: pending.length, unavailable: unavailableResults }

    if (unavailable.length === group.length || isKeyUnavailable?.()) {
      const delay = UNAVAILABLE_RETRY_DELAYS_MS[groupFailures]
      onUnavailable({ ...attempt, paused: delay !== undefined })

      if (delay === undefined) {
        throw new NeopleGroupRetryExhausted()
      }

      pending = unavailable
      groupFailures++
      await pause(delay)
      continue
    }

    onUnavailable({ ...attempt, paused: false })

    for (const index of unavailable) {
      attempts.set(index, (attempts.get(index) ?? 0) + 1)
    }

    pending = unavailable.filter((index) => attempts.get(index)! < UNAVAILABLE_SKIP_ATTEMPTS)
  }

  return group.map((_, index) => results.get(index)!)
}
