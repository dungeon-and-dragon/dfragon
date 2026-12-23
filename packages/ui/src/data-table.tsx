import type { useDataTable } from './use-data-table'

export type DataTableProps = {
  table: ReturnType<typeof useDataTable>
  fixed?: boolean
  wrap?: boolean
  'aria-label'?: string
}

export function DataTable({ table, fixed, wrap, 'aria-label': label }: DataTableProps) {
  const className = `table${fixed ? ' table-fixed' : ''}${wrap ? ' table-wrap' : ''}`

  return (
    <table className={className} aria-label={label}>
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
