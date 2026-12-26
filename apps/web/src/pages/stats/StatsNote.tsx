import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { PageNote } from '#shared/ui/PageNote'

const integer = new Intl.NumberFormat('ko-KR')

export function StatsNote({
  count,
  computedAt
}: {
  count: number
  computedAt: string
}): React.JSX.Element {
  return (
    <PageNote>
      {`캐릭터 ${integer.format(count)}, 마지막 업데이트 `}
      <time dateTime={computedAt}>{formatSeoulFullDateTime(computedAt)}</time>
    </PageNote>
  )
}
