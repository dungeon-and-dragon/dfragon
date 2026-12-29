import { formatNumber } from '@dfragon/lib/number-format'
import type { Run } from '#ops-api/ops-schemas'

type Progress = NonNullable<Run['progress']>

function progressPercent({ done, total }: Progress): number | undefined {
  if (total === null || total === 0) {
    return undefined
  }

  return Math.min(100, (done / total) * 100)
}

export function RunProgress({ progress }: { progress: Progress }): React.JSX.Element {
  const percent = progressPercent(progress)
  const countText =
    progress.total !== null
      ? `${formatNumber(progress.done)} / ${formatNumber(progress.total)}`
      : formatNumber(progress.done)

  return (
    <span className="inline-flex items-center gap-2">
      {percent !== undefined && (
        <span
          aria-hidden="true"
          className="h-[6px] w-[88px] shrink-0 overflow-hidden rounded-badge bg-control"
        >
          <i
            className="block h-full bg-fg-muted transition-[width] duration-state ease-standard"
            style={{ width: `${percent}%` }}
          />
        </span>
      )}
      <b className="num font-medium">{countText}</b>
    </span>
  )
}
