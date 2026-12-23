import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { PageNote } from '#shared/ui/PageNote'
import { RelativeTime } from '#shared/ui/RelativeTime'

const integer = new Intl.NumberFormat('ko-KR')

export function StatsNote({
  count,
  computedAt,
  archived = false
}: {
  count: number
  computedAt: string | null
  archived?: boolean
}): React.JSX.Element {
  return (
    <PageNote>
      {`캐릭터 ${integer.format(count)}`}
      {computedAt !== null && (
        <>
          {', 마지막 업데이트 '}
          {archived ? (
            <time dateTime={computedAt}>{formatSeoulFullDateTime(computedAt)}</time>
          ) : (
            <RelativeTime at={computedAt} />
          )}
        </>
      )}
    </PageNote>
  )
}
