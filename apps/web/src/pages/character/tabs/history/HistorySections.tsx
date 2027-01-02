import { artifactDisplayName } from '#shared/lib/artifact-name'
import { formatNumber } from '@dfragon/lib/number-format'
import { ArrowRightIcon, DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import { oathItemIconOf, useOathCatalog } from '#entities/catalog'
import {
  ItemIcon,
  type HistoryPoint,
  type HistoryChangeItem,
  type HistoryFieldChange,
  type HistoryNameChange,
  type ItemView,
  itemRarityOfGrade,
  ItemName,
  toItemView,
  tuneNumeral,
  enhancementKindClasses
} from '#entities/character'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { itemTableClasses } from '#pages/character/tabs/equipment/item-classes'
import { FIELD_LABELS, formatFieldValue, NAME_CHANGE_LABELS, MISSING } from './history-format'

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

function ItemChip({
  item,
  muted = false,
  icon,
  tune = null
}: {
  item: ItemView
  muted?: boolean
  icon?: string | null
  tune?: number | null
}): React.JSX.Element {
  const tuneText = tuneNumeral(tune)

  return (
    <span
      className={`inline-flex min-w-0 max-w-full items-center gap-2 ${muted ? 'opacity-70' : ''}`}
    >
      {icon !== null && <ItemIcon itemId={item.itemId} src={icon} rarity={item.rarity} size="sm" />}
      {muted ? (
        <span className="truncate text-fg-subtle">{item.itemName}</span>
      ) : (
        <span className="truncate">
          <ItemName name={item.itemName} rarity={item.rarity} />
        </span>
      )}
      {tuneText !== null && (
        <span className="num shrink-0 text-xs font-semibold text-fg-subtle">{tuneText}</span>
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

  function viewOf(entry: Parameters<typeof toItemView>[0]) {
    const view = toItemView(entry)

    if (item.kind === 'artifact') {
      return { ...view, itemName: artifactDisplayName(view.itemName) }
    }

    return view
  }

  return (
    <Replacement
      before={item.replaced && viewOf(item.replaced)}
      after={item.itemId !== null ? viewOf(item) : null}
    />
  )
}

function Replacement({
  before,
  after,
  beforeIcon,
  afterIcon,
  beforeTune,
  afterTune
}: {
  before: ItemView | null
  after: ItemView | null
  beforeIcon?: string | null
  afterIcon?: string | null
  beforeTune?: number | null
  afterTune?: number | null
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 max-sm:flex-col max-sm:items-start">
      {before !== null ? (
        <ItemChip item={before} muted icon={beforeIcon} tune={beforeTune} />
      ) : (
        <span className={BADGE}>장착</span>
      )}
      {after !== null ? (
        <span className="inline-flex min-w-0 max-w-full items-center gap-2">
          {before !== null && <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />}
          <ItemChip item={after} icon={afterIcon} tune={afterTune} />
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

type AvatarChange = HistoryPoint['avatarChanges'][number]
type OathChange = HistoryPoint['oathChanges'][number]

const UPGRADE_PREFIX = /^<묵언의 진의>\s*-\s*/
const SET_LABELS = {
  setName: '서약 세트',
  setOptionName: '서약 선택 옵션',
  setRarityName: '서약 등급',
  point: '서약 포인트'
} as const

function ChangeRow({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 max-sm:items-start max-sm:gap-2">
      <span className="w-[84px] shrink-0 text-xs whitespace-pre-line break-keep text-fg-subtle max-sm:w-[76px] max-sm:pt-1">
        {label}
      </span>
      {children}
    </li>
  )
}

function TextChange({
  before,
  after
}: {
  before: string | null
  after: string | null
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
      <span className="text-fg-subtle">{before ?? MISSING}</span>
      <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />
      <b>{after ?? MISSING}</b>
    </span>
  )
}

function AvatarRow({ change }: { change: AvatarChange }): React.JSX.Element {
  const { slotName, kind } = change
  if (kind === 'option') {
    return (
      <ChangeRow label={`${slotName}\n선택 옵션`}>
        <TextChange {...change} />
      </ChangeRow>
    )
  }
  const { before, after } = change
  const itemSuffix = kind === 'clone' ? ' 클론' : ''
  const suffix = kind === 'emblem' ? ` 엠블렘 ${formatNumber(change.slotNo)}` : itemSuffix

  return (
    <ChangeRow label={slotName + suffix}>
      <Replacement before={before && toItemView(before)} after={after && toItemView(after)} />
    </ChangeRow>
  )
}

function OathReplacement({
  change
}: {
  change: Extract<OathChange, { kind: 'info' }>
}): React.JSX.Element {
  const catalog = useOathCatalog()
  const loaded = catalog.status === 'success' ? catalog.value : null
  const before = change.before && toItemView(change.before)
  const after = change.after && toItemView(change.after)
  const showRarity =
    change.before?.itemName === change.after?.itemName &&
    change.before?.itemRarity !== change.after?.itemRarity
  const previous =
    showRarity && before
      ? { ...before, itemName: `${before.itemName} (${change.before?.itemRarity ?? MISSING})` }
      : before
  const current =
    showRarity && after
      ? { ...after, itemName: `${after.itemName} (${change.after?.itemRarity ?? MISSING})` }
      : after

  return (
    <Replacement
      before={previous}
      after={current}
      beforeIcon={loaded && before && oathItemIconOf(loaded, before)}
      afterIcon={loaded && after && oathItemIconOf(loaded, after)}
    />
  )
}

function OathRow({ change }: { change: OathChange }): React.JSX.Element {
  switch (change.kind) {
    case 'info':
      return (
        <ChangeRow label="서약">
          <OathReplacement change={change} />
        </ChangeRow>
      )
    case 'crystal':
      return (
        <ChangeRow label={`서약 결정 ${formatNumber(change.slotNo + 1)}`}>
          <Replacement
            before={change.before && toItemView(change.before)}
            after={change.after && toItemView(change.after)}
            beforeTune={change.before?.tune}
            afterTune={change.after?.tune}
          />
        </ChangeRow>
      )
    case 'tune':
      return (
        <ChangeRow label={`서약 결정 ${formatNumber(change.slotNo + 1)}`}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <ItemChip item={toItemView(change.item)} />
            <FieldChange
              change={{ field: 'tune', name: null, before: change.before, after: change.after }}
            />
          </div>
        </ChangeRow>
      )
    case 'upgrade':
      return (
        <ChangeRow label={change.stepName.replace(UPGRADE_PREFIX, '')}>
          <TextChange {...change} />
        </ChangeRow>
      )
    case 'point':
      return (
        <ChangeRow label={SET_LABELS.point}>
          <TextChange
            before={formatFieldValue('point', change.before)}
            after={formatFieldValue('point', change.after)}
          />
        </ChangeRow>
      )
    case 'setRarityName':
      return (
        <ChangeRow label={SET_LABELS.setRarityName}>
          <span className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
            <span className="text-fg-subtle">{change.before ?? MISSING}</span>
            <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-subtle" />
            {change.after !== null ? (
              <ItemName name={change.after} rarity={itemRarityOfGrade(change.after)} />
            ) : (
              <b>{MISSING}</b>
            )}
          </span>
        </ChangeRow>
      )
    default:
      return (
        <ChangeRow label={SET_LABELS[change.kind]}>
          <TextChange {...change} />
        </ChangeRow>
      )
  }
}

function oathChangeKey(change: OathChange): string {
  if ('slotNo' in change) {
    return `${change.kind}-${change.slotNo}`
  }

  if (change.kind === 'upgrade') {
    return `upgrade-${change.stepName}`
  }

  return change.kind
}

export function HistoryChanges({
  items,
  avatarChanges,
  oathChanges
}: Pick<HistoryPoint, 'items' | 'avatarChanges' | 'oathChanges'>): React.JSX.Element | null {
  if (items.length === 0 && avatarChanges.length === 0 && oathChanges.length === 0) {
    return null
  }

  return (
    <ul className="m-0 list-none border-t border-line p-0">
      {items.map((item) => (
        <ChangeRow key={changeKey(item)} label={slotLabel(item)}>
          <ItemChange item={item} />
        </ChangeRow>
      ))}
      {avatarChanges.map((change) => (
        <AvatarRow
          key={`${change.kind}-${change.slotId}-${change.kind === 'emblem' ? change.slotNo : ''}`}
          change={change}
        />
      ))}
      {oathChanges.map((change) => (
        <OathRow key={oathChangeKey(change)} change={change} />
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
            <span
              role="img"
              aria-label="에서"
              className="mx-2 inline-flex align-middle text-fg-subtle"
            >
              <ArrowRightIcon className="size-icon-sm" />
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
