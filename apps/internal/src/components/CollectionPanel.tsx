import { formatNumber } from '@dfragon/lib/number-format'
import { DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import { EMPTY_VALUE, formatDateMinute } from '#ops-app/format'
import { useCollection } from '#ops-app/ops-queries'
import { panelClasses, textClasses } from './panel-classes'
import { RequeueButton } from './RequeueButton'

export function CollectionPanel(): React.JSX.Element {
  const collection = useCollection()
  const summary = collection.data
  const failures = summary?.failures ?? []
  const failureTotal = failures.reduce((total, { count }) => total + count, 0)

  const table = useDataTable({
    data: failures,
    getRowId: ({ failure }) => failure,
    columns: [
      { id: 'failure', header: <th>실패 종류</th>, cell: ({ failure }) => <td>{failure}</td> },
      {
        id: 'count',
        header: <th className="table-num">건수</th>,
        cell: ({ count }) => <td className="table-num">{formatNumber(count)}</td>
      },
      {
        id: 'lastAttemptedAt',
        header: <th>마지막 시도</th>,
        cell: ({ lastAttemptedAt }) => (
          <td className={`${textClasses.muted} num`}>
            {lastAttemptedAt !== null ? formatDateMinute(lastAttemptedAt) : EMPTY_VALUE}
          </td>
        )
      },
      {
        id: 'requeue',
        header: <th className="table-num" />,
        cell: ({ failure, count }) => (
          <td className="text-right">
            <RequeueButton label="되돌리기" title={failure} failure={failure} count={count} />
          </td>
        )
      }
    ]
  })

  return (
    <section aria-label="수집 대기열" className={panelClasses.box}>
      <h2 className="section-title">
        수집 대기열
        <span className="section-title-actions">
          <RequeueButton
            label="전체 되돌리기"
            title="실패"
            failure={undefined}
            count={failureTotal}
          />
        </span>
      </h2>
      {summary !== undefined && (
        <dl className="flex gap-12 border-b border-line p-4 max-sm:gap-6">
          <div className="stat">
            <dt className="stat-label">대기</dt>
            <dd className="stat-value">{formatNumber(summary.waiting)}</dd>
          </div>
          <div className="stat">
            <dt className="stat-label">가장 오래된 대기</dt>
            <dd className="stat-value">
              {summary.oldestQueuedAt !== null
                ? formatDateMinute(summary.oldestQueuedAt)
                : EMPTY_VALUE}
            </dd>
          </div>
        </dl>
      )}
      {failures.length > 0 && (
        <TableScroll>
          <DataTable table={table} />
        </TableScroll>
      )}
    </section>
  )
}
