import { TableScroll, useDataTable } from '@dfragon/ui'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  EnchantLines,
  type EquipmentReinforce,
  type EquipmentRow,
  type EquipmentView,
  type ItemView,
  enhancementTextClasses
} from '#entities/character'
import { itemTableClasses } from './item-classes'
import { ItemCell } from './item-parts'

const REINFORCE_LABELS = { amplify: '증폭', enhance: '강화' } as const

const { slot, missing } = itemTableClasses

const TOOLTIP_SLOT_IDS: ReadonlySet<string> = new Set(['WEAPON', 'TITLE'])

type EquipmentTableRow =
  | { kind: 'equipment'; slotName: string | null; item: EquipmentRow }
  | { kind: 'extra'; slotName: string; item: ItemView }

function hasItemTooltip({ slotId, exalted }: EquipmentRow): boolean {
  return exalted || (slotId !== null && TOOLTIP_SLOT_IDS.has(slotId))
}

export function EquipmentTable({ view }: { view: EquipmentView }): React.JSX.Element | null {
  const { items, creature, aura } = view
  const rows: EquipmentTableRow[] = items.map((item) => ({
    kind: 'equipment',
    slotName: item.slotName,
    item
  }))

  if (creature !== null) {
    rows.push({ kind: 'extra', slotName: '크리쳐', item: creature })
  }

  if (aura !== null) {
    rows.push({ kind: 'extra', slotName: '오라', item: aura })
  }

  const table = useDataTable({
    data: rows,
    getRowId: (row, index) =>
      row.kind === 'equipment' ? `${row.slotName}-${index}` : row.slotName,
    columns: [
      {
        id: 'slot',
        header: (
          <th scope="col" className="w-[88px] max-sm:hidden">
            부위
          </th>
        ),
        cell: ({ slotName }) => <td className={`${slot} max-sm:hidden`}>{slotName}</td>
      },
      {
        id: 'item',
        header: <th scope="col">장비</th>,
        cell: (row) => (
          <td>
            {row.kind === 'equipment' ? (
              <ItemCell
                item={row.item}
                tune={row.item.tune}
                potency={row.item.potency}
                tooltip={hasItemTooltip(row.item)}
              />
            ) : (
              <ItemCell item={row.item} tune={null} tooltip />
            )}
          </td>
        )
      },
      {
        id: 'reinforce',
        header: (
          <th scope="col" className="w-[128px] max-sm:w-auto">
            강화, 증폭
          </th>
        ),
        cell: (row) =>
          row.kind === 'equipment' ? (
            <td className="whitespace-nowrap">
              <Reinforce reinforce={row.item.reinforce} refine={row.item.refine} />
            </td>
          ) : (
            <td className={missing}>{MISSING_VALUE}</td>
          )
      },
      {
        id: 'enchant',
        header: (
          <th scope="col" className="w-[400px] max-sm:w-auto">
            마법부여
          </th>
        ),
        cell: (row) =>
          row.kind === 'equipment' ? (
            <td className="[&_.text-game-enchant]:font-bold">
              <EnchantLines options={row.item.enchants} hideMinorOnMobile />
            </td>
          ) : (
            <td />
          )
      }
    ]
  })

  if (rows.length === 0) {
    return null
  }

  return (
    <TableScroll>
      <table className="table table-wrap table-fixed min-w-[920px] max-sm:table-auto max-sm:min-w-0">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

function Reinforce({
  reinforce,
  refine
}: {
  reinforce: EquipmentReinforce | null
  refine: number | null
}): React.JSX.Element {
  if (reinforce === null && refine === null) {
    return <span className={missing}>{MISSING_VALUE}</span>
  }

  return (
    <>
      {reinforce !== null && (
        <span
          title={REINFORCE_LABELS[reinforce.kind]}
          className={`num font-bold! ${enhancementTextClasses[reinforce.kind]}`}
        >
          {`+${reinforce.value}`}
        </span>
      )}
      {refine !== null && (
        <span
          className={`text-xs ${enhancementTextClasses.refine} ${reinforce !== null ? 'ml-2' : ''}`}
        >
          재련 <span className="num">{refine}</span>
        </span>
      )}
    </>
  )
}
