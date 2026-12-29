import { formatNumber } from '@dfragon/lib/number-format'
import { DataTable, useDataTable } from '@dfragon/ui'
import { queueLabel } from '#ops-app/format'
import { useQueues } from '#ops-app/ops-queries'
import { panelClasses } from './panel-classes'

export function QueuePanel(): React.JSX.Element {
  const queues = useQueues()
  const table = useDataTable({
    data: queues.data?.queues ?? [],
    getRowId: (queue) => queue.name,
    columns: [
      { id: 'name', header: <th>queue</th>, cell: (queue) => <td>{queueLabel(queue.name)}</td> },
      {
        id: 'waiting',
        header: <th className="table-num">대기</th>,
        cell: (queue) => <td className="table-num">{formatNumber(queue.waiting)}</td>
      },
      {
        id: 'running',
        header: <th className="table-num">처리 중</th>,
        cell: (queue) => <td className="table-num">{formatNumber(queue.running)}</td>
      }
    ]
  })

  return (
    <section aria-label="타임라인 queue" className={panelClasses.box}>
      <h2 className="section-title">타임라인 queue</h2>
      <DataTable table={table} />
    </section>
  )
}
