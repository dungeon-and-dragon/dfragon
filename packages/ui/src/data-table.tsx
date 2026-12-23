import { Fragment, type ReactNode } from 'react'
import type { DataTableResult, DataTableRow } from './use-data-table'

export type DataTableProps<T = unknown> = {
  table: DataTableResult<T>
  fixed?: boolean
  wrap?: boolean
  empty?: ReactNode
  renderDetail?: (row: DataTableRow<T>) => ReactNode
  'aria-label'?: string
  'aria-labelledby'?: string
}

export function DataTable<T = unknown>({
  table,
  fixed,
  wrap,
  empty,
  renderDetail,
  'aria-label': label,
  'aria-labelledby': labelledBy
}: DataTableProps<T>) {
  const className = `table${fixed ? ' table-fixed' : ''}${wrap ? ' table-wrap' : ''}`
  const pinned = table.hasPinnedColumns ? 'true' : undefined
  const style =
    table.hasPinnedColumns && table.totalWidth !== undefined
      ? { minWidth: table.totalWidth }
      : undefined
  const colSpan = Math.max(1, table.visibleColumns.length)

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
            <td colSpan={colSpan} style={{ overflow: 'visible', padding: 0 }}>
              {empty}
            </td>
          </tr>
        ) : (
          table.rows.map((row) => (
            <Fragment key={row.id}>
              <tr aria-selected={row.selected ? true : undefined}>{row.cells}</tr>
              {row.expanded && renderDetail !== undefined && (
                <tr data-detail="">
                  <td colSpan={colSpan} style={{ overflow: 'visible', padding: 0 }}>
                    {renderDetail(row)}
                  </td>
                </tr>
              )}
            </Fragment>
          ))
        )}
      </tbody>
    </table>
  )
}
