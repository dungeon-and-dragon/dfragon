import { useTransition } from 'react'
import { IconButton, RefreshIcon } from '@dfragon/ui'
import { EMPTY_VALUE, formatAgo, formatClockMinute, formatClockSecond } from '#ops-app/format'
import type { OpsPageId } from '#ops-app/pages'
import { OpsMobileMenu } from './OpsNavigation'

const WORKER_STALE_MS = 5 * 60_000

const STATUS = 'inline-flex items-center gap-2 whitespace-nowrap text-xs'
const STATUS_VALUE = 'num font-semibold'

type OpsHeaderProps = {
  page: OpsPageId
  workerSeenAt: Date | null | undefined
  readAt: Date | undefined
  onRefresh: () => Promise<void>
}

function WorkerSeen({ seenAt, readAt }: { seenAt: Date; readAt: Date }): React.JSX.Element {
  const age = readAt.getTime() - seenAt.getTime()
  const stale = age > WORKER_STALE_MS

  return (
    <span className={`${STATUS} ${stale ? 'text-fg-warning' : 'text-fg-muted'}`}>
      worker
      <b className={`${STATUS_VALUE} ${stale ? 'text-fg-warning' : 'text-fg'}`}>
        {formatClockMinute(seenAt)}
      </b>
      <span>{formatAgo(age)}</span>
    </span>
  )
}

export function OpsHeader({
  page,
  workerSeenAt,
  readAt,
  onRefresh
}: OpsHeaderProps): React.JSX.Element {
  const [refreshing, startTransition] = useTransition()

  function refresh(): void {
    startTransition(onRefresh)
  }

  return (
    <header className="topbar ops-header">
      <div className="page page-wide">
        <OpsMobileMenu page={page} />
        <div className="ops-header-status">
          {workerSeenAt != null && readAt !== undefined ? (
            <WorkerSeen seenAt={workerSeenAt} readAt={readAt} />
          ) : (
            <span className={`${STATUS} text-fg-muted`}>
              worker <b className={`${STATUS_VALUE} text-fg-subtle`}>{EMPTY_VALUE}</b>
            </span>
          )}
          <span aria-hidden="true" className="divider-v max-sm:hidden" />
          <span className={`${STATUS} text-fg-muted`}>
            <b className="num font-medium">
              {readAt !== undefined ? formatClockSecond(readAt) : EMPTY_VALUE}
            </b>
          </span>
          <IconButton
            size="sm"
            aria-label="다시 읽기"
            icon={<RefreshIcon className={refreshing ? 'motion-safe:animate-spin' : undefined} />}
            onClick={refresh}
          />
        </div>
      </div>
    </header>
  )
}
