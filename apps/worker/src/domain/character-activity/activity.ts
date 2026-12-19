import { isRecentlyActive } from '@dfragon/server-core/domain/character-activity.js'

export function latestRecentActivity(
  rows: readonly { occurredAt: Date }[],
  now: Date
): Date | undefined {
  const latest = rows.reduce<Date | undefined>((found, { occurredAt }) => {
    if (found === undefined || occurredAt > found) {
      return occurredAt
    }

    return found
  }, undefined)

  if (latest === undefined || !isRecentlyActive(latest, now)) {
    return undefined
  }

  return latest
}
