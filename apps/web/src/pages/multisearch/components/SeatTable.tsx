import { useDataTable } from '@dfragon/ui'
import { Fragment, type ReactNode } from 'react'
import { seatTableColumns } from './SeatTable.columns'
import './seat-table.css'

const columns = seatTableColumns.map((column) => ({
  id: column.label,
  col: <col style={'width' in column ? { width: column.width } : undefined} />,
  header: (
    <th scope="col" className={'end' in column ? 'text-right' : undefined}>
      {column.label}
    </th>
  )
}))

export function SeatTable<Row>({
  label,
  rows,
  getRowId,
  renderRow
}: {
  label: string
  rows: readonly Row[]
  getRowId: (row: Row) => string
  renderRow: (row: Row, index: number) => ReactNode
}): React.JSX.Element {
  const table = useDataTable({ data: rows, columns, getRowId })

  return (
    <table aria-label={label} className="table multisearch-seats max-sm:block sm:table-fixed">
      {table.colgroup}
      <thead className="max-sm:sr-only">{table.header}</thead>
      <tbody className="max-sm:block">
        {table.rows.map((row, index) => (
          <Fragment key={row.id}>{renderRow(row.original, index)}</Fragment>
        ))}
      </tbody>
    </table>
  )
}
