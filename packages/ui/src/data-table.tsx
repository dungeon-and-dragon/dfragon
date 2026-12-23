import type { DataTableResult } from './use-data-table'

export type DataTableProps = {
  table: DataTableResult<unknown>
  fixed?: boolean
  wrap?: boolean
  'aria-label'?: string
  'aria-labelledby'?: string
}

export function DataTable({
  table,
  fixed,
  wrap,
  'aria-label': label,
  'aria-labelledby': labelledBy
}: DataTableProps) {
  const className = `table${fixed ? ' table-fixed' : ''}${wrap ? ' table-wrap' : ''}`
  const pinned = table.hasPinnedColumns ? 'true' : undefined
  const style =
    table.hasPinnedColumns && table.totalWidth !== undefined
      ? { minWidth: table.totalWidth }
      : undefined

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
        {table.rows.map(({ id, cells }) => (
          <tr key={id}>{cells}</tr>
        ))}
      </tbody>
    </table>
  )
}
