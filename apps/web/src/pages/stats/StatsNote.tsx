import { formatNumber } from '@dfragon/lib/number-format'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { PageNote } from '#shared/ui/PageNote'

export function StatsNote({
  count,
  computedAt
}: {
  count: number
  computedAt: string
}): React.JSX.Element {
  return (
    <PageNote>
      {`캐릭터 ${formatNumber(count)}, 마지막 업데이트 `}
      <time dateTime={computedAt}>{formatSeoulFullDateTime(computedAt)}</time>
    </PageNote>
  )
}
