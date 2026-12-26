import { formatSeoulDateTime, formatTimeAgo } from '#shared/lib/time-format'

const REVIEW_TIME = Date.parse('2026-12-22T14:18:00+09:00')

export function BoardTime({ date }: { date: string }): React.JSX.Element {
  return (
    <time dateTime={date} title={formatSeoulDateTime(date, REVIEW_TIME)}>
      {formatTimeAgo(date, REVIEW_TIME)}
    </time>
  )
}
