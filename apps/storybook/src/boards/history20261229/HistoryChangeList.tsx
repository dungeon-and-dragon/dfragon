import { formatNumber } from '@dfragon/lib/number-format'
import { ArrowRightIcon, DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import {
  enhancementKindClasses,
  formatPoint,
  type HistoryFieldChange,
  type HistoryNameChange,
  ItemIcon,
  ItemName,
  itemRarityOfGrade,
  signedEnchantValue,
  tuneNumeral
} from '#entities/character'
import {
  formatSeoulDateTime,
  formatSeoulFullDateTime,
  formatTimeAgo
} from '#shared/lib/time-format'
import {
  ARTIFACT_COLOR_LABELS,
  BOARD_NOW,
  type BoardChangeItem,
  type BoardHistoryRecord,
  type BoardItemRef
} from './history.fixture'

const FIELD_LABELS: Readonly<Record<HistoryFieldChange['field'], string>> = {
  reinforce: '강화',
  amplify: '증폭',
  refine: '재련',
  tune: '조율',
  enchant: '마법부여',
  rarity: '등급',
  point: '세트 포인트'
}

const AFTER_TONES: Partial<Record<HistoryFieldChange['field'], string>> = {
  ...enhancementKindClasses,
  enchant: 'text-game-enchant',
  point: 'text-game-set'
}

const NAME_CHANGE_LABELS: Readonly<Record<HistoryNameChange['kind'], string>> = {
  character: '캐릭터명',
  adventure: '모험단명'
}

export function formatRecordDate(iso: string): string {
  return formatTimeAgo(iso, BOARD_NOW)
}

export function formatRecordTitle(iso: string): string {
  return formatSeoulDateTime(iso, BOARD_NOW)
}

export function formatSignedDelta(
  current: number,
  previous: number | undefined,
  format: (value: number) => string = formatNumber
): Readonly<{ text: string; direction: 'up' | 'down' }> | null {
  if (previous === undefined || current === previous) {
    return null
  }

  const diff = current - previous
  const direction = diff > 0 ? 'up' : 'down'
  const sign = diff > 0 ? '+' : '-'

  const text = `${sign}${format(Math.abs(diff))}`

  return { text, direction }
}

function formatFieldValue(
  field: HistoryFieldChange['field'],
  value: HistoryFieldChange['before']
): string {
  if (value === null) {
    return '-'
  }

  if (typeof value === 'string') {
    if (field === 'enchant') {
      return signedEnchantValue(value)
    }

    return formatNumber(value)
  }

  switch (field) {
    case 'reinforce':
    case 'amplify': {
      if (value > 0) {
        return `+${formatNumber(value)}`
      }

      return formatNumber(value)
    }
    case 'enchant':
      return signedEnchantValue(value)
    case 'tune': {
      const numeral = tuneNumeral(value)

      if (numeral !== null) {
        return numeral
      }

      return formatNumber(value)
    }
    case 'point':
      return formatPoint(value)
    case 'refine':
    case 'rarity':
      return formatNumber(value)
  }
}

function ItemChip({ item, muted }: { item: BoardItemRef; muted?: boolean }): React.JSX.Element {
  const rarity = itemRarityOfGrade(item.itemRarity)

  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${muted ? 'opacity-70' : ''}`}>
      <span className="shrink-0">
        <ItemIcon itemId={item.itemId} rarity={rarity} size="sm" />
      </span>
      {muted ? (
        <span className="min-w-0 truncate text-sm text-fg-subtle">{item.itemName}</span>
      ) : (
        <span className="min-w-0 truncate">
          <ItemName name={item.itemName} rarity={rarity} />
        </span>
      )}
    </span>
  )
}

function FieldChangeBadge({ change }: { change: HistoryFieldChange }): React.JSX.Element {
  const { field, name, before, after } = change
  const afterTone = AFTER_TONES[field] ?? 'text-fg'

  return (
    <span className="inline-flex flex-wrap items-center gap-1 rounded-badge bg-surface px-2 py-1 text-xs">
      <span className="text-fg-subtle">{FIELD_LABELS[field]}</span>
      {name !== null && <span className="text-fg-muted">{name}</span>}
      <span className="num text-fg-subtle">{formatFieldValue(field, before)}</span>
      <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />
      <span className={`num font-semibold ${afterTone}`}>{formatFieldValue(field, after)}</span>
    </span>
  )
}

function ReplacedItemPair({
  before,
  after
}: {
  before: BoardItemRef | null
  after: BoardItemRef | null
}): React.JSX.Element {
  if (before === null && after !== null) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="badge bg-inset text-fg-muted">장착</span>
        <ItemChip item={after} />
      </div>
    )
  }

  if (before !== null && after === null) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ItemChip item={before} muted />
        <span className="badge bg-inset text-fg-subtle">해제</span>
      </div>
    )
  }

  if (before === null || after === null) {
    return <span className="text-fg-subtle">-</span>
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 max-sm:flex-col max-sm:items-start">
      <ItemChip item={before} muted />
      <span className="inline-flex min-w-0 items-center gap-2">
        <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />
        <ItemChip item={after} />
      </span>
    </div>
  )
}

function ChangeRow({ item }: { item: BoardChangeItem }): React.JSX.Element {
  switch (item.kind) {
    case 'equipment':
      return (
        <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 max-sm:items-start max-sm:gap-2">
          <span className="w-[84px] shrink-0 text-xs whitespace-nowrap text-fg-subtle max-sm:w-[72px] max-sm:pt-1">
            {item.slotName}
          </span>
          {item.fields.length === 0 ? (
            <ReplacedItemPair before={item.before} after={item.after} />
          ) : (
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {item.after !== null && <ItemChip item={item.after} />}
              <div className="flex flex-wrap items-center gap-2">
                {item.fields.map((change) => (
                  <FieldChangeBadge key={`${change.field}-${change.name ?? ''}`} change={change} />
                ))}
              </div>
            </div>
          )}
        </li>
      )
    case 'artifact':
      return (
        <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 max-sm:items-start max-sm:gap-2">
          <span className="w-[84px] shrink-0 text-xs whitespace-nowrap text-fg-subtle max-sm:w-[72px] max-sm:pt-1">
            {`아티팩트 ${ARTIFACT_COLOR_LABELS[item.slotColor]}`}
          </span>
          <ReplacedItemPair before={item.before} after={item.after} />
        </li>
      )
    case 'set':
      return (
        <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 max-sm:items-start max-sm:gap-2">
          <span className="w-[84px] shrink-0 text-xs whitespace-nowrap text-fg-subtle max-sm:w-[72px] max-sm:pt-1">
            세트
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span className="font-semibold text-fg">{item.setItemName}</span>
            <div className="flex flex-wrap items-center gap-2">
              {item.fields.map((change) => (
                <FieldChangeBadge key={change.field} change={change} />
              ))}
            </div>
          </div>
        </li>
      )
  }
}

function changeRowKey(item: BoardChangeItem, index: number): string {
  switch (item.kind) {
    case 'equipment':
      return `eq-${item.slotId}-${index}`
    case 'artifact':
      return `art-${item.slotColor}-${index}`
    case 'set':
      return `set-${item.setItemId}-${index}`
  }
}

export function OtherChangedTags({
  sections,
  onTintedSurface = false
}: {
  sections: readonly string[]
  onTintedSurface?: boolean
}): React.JSX.Element | null {
  if (sections.length === 0) {
    return null
  }

  const badgeTone = onTintedSurface
    ? 'badge border border-line bg-canvas text-fg-muted'
    : 'badge bg-inset text-fg-muted'

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {sections.map((section) => (
        <span key={section} className={badgeTone}>
          {`${section} 변경`}
        </span>
      ))}
    </span>
  )
}

export function RecordChangesList({
  record,
  showFirstRow = true
}: {
  record: BoardHistoryRecord
  showFirstRow?: boolean
}): React.JSX.Element | null {
  if (record.first) {
    if (!showFirstRow) {
      return null
    }

    return <div className="px-4 py-3 text-sm text-fg-subtle">첫 저장</div>
  }

  return (
    <ul className="m-0 list-none p-0">
      {record.items.map((item, index) => (
        <ChangeRow key={changeRowKey(item, index)} item={item} />
      ))}
    </ul>
  )
}

export function BoardNameChanges({
  changes
}: {
  changes: readonly HistoryNameChange[]
}): React.JSX.Element | null {
  const reversed = changes.toReversed()
  const table = useDataTable({
    data: reversed,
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
          <td
            title={formatSeoulFullDateTime(at)}
            className="text-xs whitespace-nowrap tabular-nums text-fg-subtle"
          >
            {formatTimeAgo(at, BOARD_NOW)}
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
          <td className="whitespace-nowrap">
            <span className="badge bg-inset text-fg-muted">{NAME_CHANGE_LABELS[kind]}</span>
          </td>
        )
      },
      {
        id: 'name',
        header: <th scope="col">이름</th>,
        cell: ({ kind, before, after }) => (
          <td className="whitespace-nowrap">
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="text-fg-subtle">{before}</span>
              <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />
              <span className={`font-semibold ${kind === 'adventure' ? 'text-fg-muted' : ''}`}>
                {after}
              </span>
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
      <h2 className="section-title">
        이름 변경
        <span className="section-title-count">{formatNumber(changes.length)}</span>
      </h2>
      <TableScroll>
        <DataTable table={table} wrap />
      </TableScroll>
    </section>
  )
}
