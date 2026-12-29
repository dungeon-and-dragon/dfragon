import { formatNumber } from '@dfragon/lib/number-format'
import { Button, DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import type { Job, Run } from '#ops-api/ops-schemas'
import {
  EMPTY_VALUE,
  formatDateSecond,
  formatDuration,
  formatSummary,
  runDuration,
  TRIGGER_LABELS
} from '#ops-app/format'
import { useRunHistory } from '#ops-app/ops-queries'
import { panelClasses, textClasses } from './panel-classes'
import { RunProgress } from './RunProgress'
import { RunStatusTag } from './RunStatusTag'

function Blank(): React.JSX.Element {
  return <span className={textClasses.subtle}>{EMPTY_VALUE}</span>
}

function notificationStatus(summary: NonNullable<Run['summary']>) {
  if (summary.unauthorized) {
    return '인증 실패'
  }

  if (summary.limited) {
    return '요청 제한'
  }

  if (summary.enabled) {
    return '발송 켜짐'
  }

  return '발송 꺼짐'
}

function formatNotificationCount(value: NonNullable<Run['summary']>[string]) {
  if (typeof value === 'number' || typeof value === 'string') {
    return formatNumber(value)
  }

  return null
}

function NotificationSummary({ summary }: { summary: NonNullable<Run['summary']> }) {
  const status = notificationStatus(summary)

  return (
    <div className="max-w-[384px] whitespace-pre-line break-all">
      {summary.dryRun ? '미리보기, ' : null}
      {status}
      <div>
        대기 {formatNotificationCount(summary.pending)}, 발송{' '}
        {formatNotificationCount(summary.sent)}, 재시도 {formatNotificationCount(summary.retry)},
        실패 {formatNotificationCount(summary.failed)}, 결과 불명{' '}
        {formatNotificationCount(summary.ambiguous)}
      </div>
      {typeof summary.preview === 'number' ? formatNumber(summary.preview) : summary.preview}
    </div>
  )
}

export function RunHistory({ jobs, now }: { jobs: readonly Job[]; now: Date }): React.JSX.Element {
  const runs = useRunHistory()
  const rows = runs.data?.pages.flatMap((page) => page.runs) ?? []
  const displayNames = new Map(jobs.map(({ name, displayName }) => [name, displayName]))

  const table = useDataTable({
    data: rows,
    getRowId: (run) => String(run.id),
    columns: [
      {
        id: 'job',
        header: <th>job</th>,
        cell: ({ jobName }) => (
          <td>
            <span className={textClasses.twoLine}>
              <span className="font-semibold text-fg">{displayNames.get(jobName) ?? jobName}</span>
              <small className={textClasses.small}>{jobName}</small>
            </span>
          </td>
        )
      },
      {
        id: 'trigger',
        header: <th>계기</th>,
        cell: ({ trigger }) => <td className={textClasses.muted}>{TRIGGER_LABELS[trigger]}</td>
      },
      {
        id: 'status',
        header: <th>상태</th>,
        cell: ({ status }) => (
          <td>
            <RunStatusTag status={status} />
          </td>
        )
      },
      {
        id: 'startedAt',
        header: <th>시작</th>,
        cell: ({ startedAt }) => (
          <td className="num">{startedAt !== null ? formatDateSecond(startedAt) : <Blank />}</td>
        )
      },
      {
        id: 'duration',
        header: <th className="table-num">걸린 시간</th>,
        cell: (run) => {
          const duration = runDuration(run, now)

          return (
            <td className="table-num">
              {duration !== undefined ? formatDuration(duration) : <Blank />}
            </td>
          )
        }
      },
      {
        id: 'progress',
        header: <th>진행률</th>,
        cell: ({ progress }) => (
          <td>{progress !== null ? <RunProgress progress={progress} /> : <Blank />}</td>
        )
      },
      {
        id: 'summary',
        header: <th>결과</th>,
        cell: ({ jobName, summary }) => {
          if (jobName === 'dnf-notifications' && summary) {
            return (
              <td>
                <NotificationSummary summary={summary} />
              </td>
            )
          }

          return <td className="num">{summary !== null ? formatSummary(summary) : <Blank />}</td>
        }
      },
      {
        id: 'error',
        header: <th>오류</th>,
        cell: (run) => {
          const [error] = run.error ?? []

          return (
            <td>
              {error !== undefined ? (
                <span className={textClasses.twoLine}>
                  <span>{error.name}</span>
                  {error.code !== undefined && (
                    <small className={textClasses.small}>{error.code}</small>
                  )}
                </span>
              ) : (
                <Blank />
              )}
            </td>
          )
        }
      }
    ]
  })

  function handleMore(): void {
    runs.fetchNextPage()
  }

  return (
    <section aria-label="실행 이력" className={panelClasses.box}>
      <h2 className="section-title">실행 이력</h2>
      <TableScroll>
        <DataTable table={table} />
      </TableScroll>
      {runs.hasNextPage && (
        <div className="flex justify-center py-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={runs.isFetchingNextPage}
            onClick={handleMore}
          >
            더 보기
          </Button>
        </div>
      )}
    </section>
  )
}
