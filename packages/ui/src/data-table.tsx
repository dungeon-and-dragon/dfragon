import type { ReactNode } from 'react'
import type { DataTableResult } from './use-data-table'

export type DataTableProps = {
  table: DataTableResult<unknown>
  fixed?: boolean
  wrap?: boolean
  empty?: ReactNode
  'aria-label'?: string
  'aria-labelledby'?: string
}

export function DataTable({
  table,
  fixed,
  wrap,
  empty,
  'aria-label': label,
  'aria-labelledby': labelledBy
}: DataTableProps) {
  const className = `table${fixed ? ' table-fixed' : ''}${wrap ? ' table-wrap' : ''}`
  const pinned = table.hasPinnedColumns ? 'true' : undefined
  const style =
    table.hasPinnedColumns && table.totalWidth !== undefined
      ? { minWidth: table.totalWidth }
      : undefined
  const emptyColSpan = Math.max(1, table.visibleColumns.length)

  return (
    <table
      className={className}
      aria-label={label}
      aria-labelledby={labelledBy}
      data-pinned={pinned}
      style={style}
    >
      {table.colgroup}
      <thead>{table.header}</thead>
      <tbody>
        {table.rows.length === 0 && empty !== undefined ? (
          <tr>
            <td colSpan={emptyColSpan} style={{ overflow: 'visible', padding: 0 }}>
              {empty}
            </td>
          </tr>
        ) : (
          table.rows.map(({ id, cells }) => <tr key={id}>{cells}</tr>)
        )}
      </tbody>
    </table>
  )
}
