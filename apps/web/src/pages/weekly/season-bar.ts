import type { ActivitySeason } from '#entities/adventure-guild'

export type SeasonBar =
  | Readonly<{ state: 'ready' }>
  | Readonly<{ state: 'locked' }>
  | Readonly<{ state: 'backfill'; progress: number; running: boolean }>

export function backfillProgress(done: number, total: number): number {
  if (total === 0) {
    return 0
  }

  return Math.min(done / total, 1)
}

export function seasonBar({ available, backfill }: ActivitySeason): SeasonBar {
  const backfilled = backfill === undefined || backfill.done >= backfill.total

  if (!available) {
    return { state: 'locked' }
  }

  if (backfilled) {
    return { state: 'ready' }
  }

  return {
    state: 'backfill',
    progress: backfillProgress(backfill.done, backfill.total),
    running: backfill.running
  }
}
