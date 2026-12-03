import { formatSeoulMonthDay, formatSeoulTime } from '#shared/lib/time-format'
import { SKILL_PATCH_DATES } from './skill-patch-board'

export type PatchSample = Readonly<{ label: string; sampleSize: number }>

type SnapshotSample = Readonly<{ computedAt: string | null; sampleSize: number }>

function computedLabelOf(computedAt: string | null, snapshotDate: string): string {
  if (computedAt === null) {
    return snapshotDate.slice(5)
  }

  const at = Date.parse(computedAt)

  return `${formatSeoulMonthDay(at)} ${formatSeoulTime(at)}`
}

// 패치 후 값은 매시 새로 계산해 날짜 대신 계산한 시각을 보인다.
export function patchSamplesOf(before: SnapshotSample, after: SnapshotSample): PatchSample[] {
  const beforeLabel = SKILL_PATCH_DATES.before.slice(5)
  const afterLabel = computedLabelOf(after.computedAt, SKILL_PATCH_DATES.after)

  return [
    { label: beforeLabel, sampleSize: before.sampleSize },
    { label: afterLabel, sampleSize: after.sampleSize }
  ]
}

export function patchPeriodOf(before: SnapshotSample, after: SnapshotSample): string {
  const beforeLabel = computedLabelOf(before.computedAt, SKILL_PATCH_DATES.before)
  const afterLabel = computedLabelOf(after.computedAt, SKILL_PATCH_DATES.after)

  return `${beforeLabel} → ${afterLabel}`
}
