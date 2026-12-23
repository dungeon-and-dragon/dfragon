import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef
} from '@tanstack/react-table'
import { Fragment, useMemo, type ReactNode } from 'react'

export interface TableColumn<T> {
  id: string
  col?: ReactNode
  header?: ReactNode
  cell?: (data: T, index: number) => ReactNode
  compare?: (a: T, b: T) => number
  sortValue?: (row: T) => number | null | undefined
}

interface DataTableOptions<T> {
  data: readonly T[]
  getRowId: (row: T, index: number) => string
  columns: readonly (TableColumn<T> | false | null | undefined)[]
  sort?: { id: string; desc: boolean }
}

function columnDefinition<T>(column: TableColumn<T>, descending: boolean): ColumnDef<T> {
  const { id, compare, sortValue } = column

  if (sortValue !== undefined) {
    const sortUndefined = descending ? -1 : 1

    return {
      id,
      accessorFn: (row) => {
        const value = sortValue(row)

        if (value === null) {
          return undefined
        }

        return value
      },
      sortingFn: 'basic',
      sortUndefined
    }
  }

  if (compare === undefined) {
    return { id, enableSorting: false }
  }

  return {
    id,
    accessorFn: (row) => row,
    sortUndefined: false,
    sortingFn: (a, b) => compare(a.original, b.original)
  }
}

export function useDataTable<T>({ data, getRowId, columns, sort }: DataTableOptions<T>) {
  const activeColumns = columns.filter((column) => column != null && column !== false)
  const columnsById = new Map(activeColumns.map((column) => [column.id, column]))
  const sortColumn = sort !== undefined ? columnsById.get(sort.id) : undefined
  const sortValue = sortColumn?.sortValue
  const tableData = useMemo(() => [...data], [data, getRowId, sortValue])
  const canSort = sortColumn?.compare !== undefined || sortValue !== undefined
  const sorting = sort !== undefined && canSort ? [sort] : []
  const definitions = activeColumns.map((column) => columnDefinition(column, sort?.desc === true))
  const coreRowModel = getCoreRowModel<T>()
  const sortedRowModel = getSortedRowModel<T>()
  const table = useReactTable({
    data: tableData,
    columns: definitions,
    getRowId,
    state: { sorting },
    autoResetPageIndex: false,
    getCoreRowModel: coreRowModel,
    getSortedRowModel: sortedRowModel
  })

  const headers = table.getHeaderGroups().flatMap((group) => group.headers)
  const hasColgroup = activeColumns.some((column) => column.col != null)
  const colgroup = hasColgroup ? (
    <colgroup>
      {headers.map(({ column }) => (
        <Fragment key={column.id}>{columnsById.get(column.id)?.col ?? <col />}</Fragment>
      ))}
    </colgroup>
  ) : null

  const header = (
    <tr>
      {headers.map(({ column }) => (
        <Fragment key={column.id}>{columnsById.get(column.id)?.header}</Fragment>
      ))}
    </tr>
  )

  const hasCells = activeColumns.some((column) => column.cell !== undefined)
  const rows = table.getRowModel().rows.map((row, index) => {
    const cells = hasCells
      ? row
          .getVisibleCells()
          .map(({ column }) => (
            <Fragment key={column.id}>
              {columnsById.get(column.id)?.cell?.(row.original, index)}
            </Fragment>
          ))
      : null

    return { id: row.id, original: row.original, cells }
  })

  return { colgroup, header, rows }
}
