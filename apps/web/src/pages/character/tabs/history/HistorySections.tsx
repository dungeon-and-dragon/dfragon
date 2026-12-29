import { formatNumber } from '@dfragon/lib/number-format'
import { ArrowRightIcon, DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import {
  ItemIcon,
  type HistoryChangeItem,
  type HistoryFieldChange,
  type HistoryNameChange,
  type ItemView,
  ItemName,
  toItemView,
  enhancementKindClasses
} from '#entities/character'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { itemTableClasses } from '#pages/character/tabs/equipment/item-classes'
import { FIELD_LABELS, formatFieldValue, NAME_CHANGE_LABELS } from './history-format'

const AFTER_TONES: Partial<Record<HistoryFieldChange['field'], string>> = {
  ...enhancementKindClasses,
  enchant: 'text-game-enchant'
}

const ARTIFACT_COLORS = new Map([
  ['RED', '레드'],
  ['BLUE', '블루'],
  ['GREEN', '그린']
])
const BADGE = 'badge bg-inset text-fg-muted'

export function Heading({ title, count }: { title: string; count: number }): React.JSX.Element {
  return (
    <h2 className={itemTableClasses.heading}>
      {title}
      <span className={itemTableClasses.count}>{formatNumber(count)}</span>
    </h2>
  )
}

function ItemChip({ item, muted = false }: { item: ItemView; muted?: boolean }): React.JSX.Element {
  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center gap-2 ${muted ? 'opacity-70' : ''}`}
    >
      <ItemIcon itemId={item.itemId} rarity={item.rarity} size="sm" />
      {muted ? (
        <span className="truncate text-fg-subtle">{item.itemName}</span>
      ) : (
        <span className="truncate">
          <ItemName name={item.itemName} rarity={item.rarity} />
        </span>
      )}
    </span>
  )
}

function FieldChange({ change }: { change: HistoryFieldChange }): React.JSX.Element {
  const { field, name, before, after } = change

  return (
    <span className="inline-flex flex-wrap items-center gap-1 rounded-badge bg-surface px-2 py-1 text-xs">
      <span className="text-fg-subtle">{FIELD_LABELS[field]}</span>
      {name !== null && <span className="text-fg-muted">{name}</span>}
      <span className="num text-fg-subtle">{formatFieldValue(field, before)}</span>
      <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />
      <span className={`num font-semibold ${AFTER_TONES[field] ?? 'text-fg'}`}>
        {formatFieldValue(field, after)}
      </span>
    </span>
  )
}

function ItemChange({ item }: { item: HistoryChangeItem }): React.JSX.Element {
  if (item.kind === 'set' || (item.kind === 'equipment' && item.fields.length > 0)) {
    return (
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {item.kind === 'set' ? <b>{item.setItemName}</b> : <ItemChip item={toItemView(item)} />}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {item.fields.map((change) => (
            <FieldChange key={`${change.field}-${change.name}`} change={change} />
          ))}
        </div>
      </div>
    )
  }

  const { replaced } = item

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 max-sm:flex-col max-sm:items-start">
      {replaced !== null ? (
        <ItemChip item={toItemView(replaced)} muted />
      ) : (
        <span className={BADGE}>장착</span>
      )}
      {item.itemId !== null ? (
        <span className="inline-flex min-w-0 max-w-full items-center gap-2">
          {replaced !== null && <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />}
          <ItemChip item={toItemView(item)} />
        </span>
      ) : (
        <span className={BADGE}>해제</span>
      )}
    </div>
  )
}

function slotLabel(item: HistoryChangeItem): string {
  switch (item.kind) {
    case 'equipment':
      return item.slotName
    case 'artifact':
      return `아티팩트 ${ARTIFACT_COLORS.get(item.slotColor) ?? item.slotColor}`
    case 'set':
      return '세트'
  }
}

function changeKey(item: HistoryChangeItem): string {
  switch (item.kind) {
    case 'equipment':
      return `equipment-${item.slotId}`
    case 'artifact':
      return `artifact-${item.slotColor}`
    case 'set':
      return `set-${item.setItemId}`
  }
}

export function HistoryChanges({
  items
}: {
  items: readonly HistoryChangeItem[]
}): React.JSX.Element | null {
  if (items.length === 0) {
    return null
  }

  return (
    <ul className="m-0 list-none border-t border-line p-0">
      {items.map((item) => (
        <li
          key={changeKey(item)}
          className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 max-sm:items-start max-sm:gap-2"
        >
          <span className="w-[84px] shrink-0 text-xs whitespace-nowrap text-fg-subtle max-sm:w-[76px] max-sm:pt-1">
            {slotLabel(item)}
          </span>
          <ItemChange item={item} />
        </li>
      ))}
    </ul>
  )
}

export function NameChanges({
  changes
}: {
  changes: readonly HistoryNameChange[]
}): React.JSX.Element | null {
  const reversedChanges = changes.toReversed()
  const table = useDataTable({
    data: reversedChanges,
    getRowId: ({ kind, at }, index) => `${index}-${kind}-${at}`,
    columns: [
      {
        id: 'date',
        header: (
          <th scope="col" className="whitespace-nowrap sm:w-[160px]">
            일시
          </th>
        ),
        cell: ({ at }) => (
          <td>
            <RelativeTime
              at={at}
              className="text-xs whitespace-nowrap tabular-nums text-fg-subtle"
            />
          </td>
        )
      },
      {
        id: 'kind',
        header: (
          <th scope="col" className="whitespace-nowrap sm:w-[96px]">
            구분
          </th>
        ),
        cell: ({ kind }) => (
          <td>
            <span className={BADGE}>{NAME_CHANGE_LABELS[kind]}</span>
          </td>
        )
      },
      {
        id: 'name',
        header: <th scope="col">이름</th>,
        cell: ({ kind, before, after }) => (
          <td>
            <span className="text-fg-subtle">{before}</span>
            <span aria-label="에서" className="mx-2 text-fg-subtle">
              →
            </span>
            <span className={`font-semibold ${kind === 'adventure' ? 'text-fg-muted' : ''}`}>
              {after}
            </span>
          </td>
        )
      }
    ]
  })

  if (changes.length === 0) {
    return null
  }

  return (
    <section aria-label="이름 변경" className="border-t border-line">
      <Heading title="이름 변경" count={changes.length} />
      <TableScroll>
        <DataTable table={table} wrap />
      </TableScroll>
    </section>
  )
}
