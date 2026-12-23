import { useDataTable } from '@dfragon/ui'
import { Fragment, type ReactNode } from 'react'
import { seatTableColumns } from './SeatTable.columns'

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
    // 열 폭을 내용과 관계없이 지키도록 고정 배치로 두고, 넘치는 글자는 칸 안에서 말줄임한다.
    <table aria-label={label} className="table table-fixed">
      {table.colgroup}
      <thead>{table.header}</thead>
      <tbody>
        {table.rows.map((row, index) => (
          <Fragment key={row.id}>{renderRow(row.original, index)}</Fragment>
        ))}
      </tbody>
    </table>
  )
}
