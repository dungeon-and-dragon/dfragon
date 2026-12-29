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

const ARTIFACT_EVENT_PREFIX_PATTERN = /^\[이벤트\]/
const ARTIFACT_DOT_CLASSES = new Map([
  ['RED', 'bg-fg-danger'],
  ['BLUE', 'bg-score-dealer'],
  ['GREEN', 'bg-fg-success']
])

type EquipmentTableRow =
  | { kind: 'equipment'; slotName: string | null; item: EquipmentRow }
  | { kind: 'aura'; slotName: '오라'; item: ItemView }
  | { kind: 'creature'; slotName: '크리쳐'; item: ItemView }
  | { kind: 'artifact'; slotName: '아티팩트'; item: EquipmentView['artifacts'][number] }

function hasItemTooltip({ slotId, exalted }: EquipmentRow): boolean {
  return exalted || (slotId !== null && TOOLTIP_SLOT_IDS.has(slotId))
}

export function EquipmentTable({ view }: { view: EquipmentView }): React.JSX.Element | null {
  const { items, aura, creature, artifacts } = view
  const rows: EquipmentTableRow[] = items.map((item) => ({
    kind: 'equipment',
    slotName: item.slotName,
    item
  }))

  if (aura !== null) {
    rows.push({ kind: 'aura', slotName: '오라', item: aura })
  }

  if (creature !== null) {
    rows.push({ kind: 'creature', slotName: '크리쳐', item: creature })
  } else {
    for (const item of artifacts) {
      rows.push({ kind: 'artifact', slotName: '아티팩트', item })
    }
  }

  const table = useDataTable({
    data: rows,
    getRowId: (row, index) => {
      if (row.kind === 'equipment' || row.kind === 'artifact') {
        return `${row.slotName}-${index}`
      }

      return row.kind
    },
    columns: [
      {
        id: 'slot',
        header: (
          <th scope="col" className="w-[88px] max-sm:hidden">
            부위
          </th>
        ),
        cell: (row) => (
          <td className={`${slot} max-sm:hidden`}>
            {row.kind === 'artifact' ? (
              <span className="inline-flex items-center gap-2">
                <ArtifactDot slotColor={row.item.slotColor} />
                {row.slotName}
              </span>
            ) : (
              row.slotName
            )}
          </td>
        )
      },
      {
        id: 'item',
        header: <th scope="col">장비</th>,
        cell: (row) => {
          if (row.kind === 'equipment') {
            return (
              <td>
                <ItemCell
                  item={row.item}
                  tune={row.item.tune}
                  potency={row.item.potency}
                  tooltip={hasItemTooltip(row.item)}
                />
              </td>
            )
          }

          if (row.kind === 'artifact') {
            return (
              <td>
                <ArtifactItem item={row.item} mobileDotOnly />
              </td>
            )
          }

          return (
            <td>
              <ItemCell item={row.item} tune={null} tooltip />
            </td>
          )
        }
      },
      {
        id: 'reinforce',
        header: (
          <th scope="col" className="w-[128px] max-sm:w-auto">
            강화, 증폭
          </th>
        ),
        cell: (row) => {
          if (row.kind === 'creature') {
            return (
              <td colSpan={2}>{artifacts.length > 0 && <ArtifactList artifacts={artifacts} />}</td>
            )
          }

          if (row.kind !== 'equipment') {
            return <td className={missing}>{row.kind === 'aura' && MISSING_VALUE}</td>
          }

          return (
            <td className="whitespace-nowrap">
              <Reinforce reinforce={row.item.reinforce} refine={row.item.refine} />
            </td>
          )
        }
      },
      {
        id: 'enchant',
        header: (
          <th scope="col" className="w-[400px] max-sm:w-auto">
            마법부여
          </th>
        ),
        cell: (row) => {
          if (row.kind === 'creature') {
            return null
          }

          if (row.kind !== 'equipment') {
            return <td />
          }

          return (
            <td className="max-sm:whitespace-nowrap [&_.text-game-enchant]:font-bold">
              <EnchantLines options={row.item.enchants} hideMinorOnMobile />
            </td>
          )
        }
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

function ArtifactList({ artifacts }: Pick<EquipmentView, 'artifacts'>): React.JSX.Element {
  return (
    <ul
      aria-label="아티팩트"
      className="m-0 flex list-none items-center gap-2 p-0 text-xs max-sm:flex-col max-sm:items-start"
    >
      {artifacts.map((item) => (
        <li key={item.slotColor ?? item.itemId ?? item.itemName} className="min-w-0">
          <ArtifactItem item={item} />
        </li>
      ))}
    </ul>
  )
}

function ArtifactItem({
  item,
  mobileDotOnly = false
}: {
  item: EquipmentView['artifacts'][number]
  mobileDotOnly?: boolean
}): React.JSX.Element {
  const itemName = item.itemName?.replace(ARTIFACT_EVENT_PREFIX_PATTERN, '') ?? null

  return (
    <div className="flex items-center gap-2">
      <ArtifactDot slotColor={item.slotColor} mobileOnly={mobileDotOnly} />
      <ItemCell item={{ ...item, itemName }} tune={null} />
    </div>
  )
}

function ArtifactDot({
  slotColor,
  mobileOnly = false
}: {
  slotColor: string | null
  mobileOnly?: boolean
}): React.JSX.Element | null {
  const tone = slotColor !== null ? ARTIFACT_DOT_CLASSES.get(slotColor) : undefined
  if (tone === undefined) {
    return null
  }

  return (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-badge ${tone} ${mobileOnly ? 'hidden max-sm:block' : ''}`}
    />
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
