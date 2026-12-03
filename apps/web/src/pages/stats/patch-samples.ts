import { formatSeoulMonthDay, formatSeoulTime } from '#shared/lib/time-format'
import { SKILL_PATCH_DATES } from './skill-patch-board'

export type PatchSample = Readonly<{ label: string; sampleSize: number }>

type SnapshotSample = Readonly<{ computedAt: string | null; sampleSize: number }>

const BEFORE_LABEL = SKILL_PATCH_DATES.before.slice(5)

function afterLabelOf(computedAt: string | null): string {
  if (computedAt === null) {
    return SKILL_PATCH_DATES.after.slice(5)
  }

  const at = Date.parse(computedAt)

  return `${formatSeoulMonthDay(at)} ${formatSeoulTime(at)}`
}

// 패치 후 값은 매시 새로 계산해 날짜 대신 계산한 시각을 보인다.
export function patchSamplesOf(before: SnapshotSample, after: SnapshotSample): PatchSample[] {
  const afterLabel = afterLabelOf(after.computedAt)

  return [
    { label: BEFORE_LABEL, sampleSize: before.sampleSize },
    { label: afterLabel, sampleSize: after.sampleSize }
  ]
}

export function patchPeriodOf(after: SnapshotSample): string {
  const afterLabel = afterLabelOf(after.computedAt)

  return `${BEFORE_LABEL} → ${afterLabel}`
}
