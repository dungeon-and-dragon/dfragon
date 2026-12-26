import { DataTable, useDataTable } from '@dfragon/ui'
import type { ItemView } from '#entities/character'
import { itemTableClasses } from './item-classes'
import { ItemCell } from './item-parts'

export type SlotItemRow = Readonly<{ key: string; slot: React.ReactNode; item: ItemView }>

const { slot: slotCell } = itemTableClasses

export function SlotItemTable({
  itemLabel,
  rows
}: {
  itemLabel: string
  rows: readonly SlotItemRow[]
}): React.JSX.Element {
  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.key,
    columns: [
      {
        id: 'slot',
        header: (
          <th scope="col" className="w-[96px] max-sm:hidden">
            부위
          </th>
        ),
        cell: ({ slot }) => <td className={`${slotCell} max-sm:hidden`}>{slot}</td>
      },
      {
        id: 'item',
        header: <th scope="col">{itemLabel}</th>,
        cell: ({ item }) => (
          <td>
            <ItemCell item={item} tune={null} />
          </td>
        )
      }
    ]
  })

  return <DataTable table={table} />
}
