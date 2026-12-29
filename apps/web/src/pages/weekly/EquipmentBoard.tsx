import { formatNumber } from '@dfragon/lib/number-format'
import {
  IconButton,
  PinIcon,
  type TableColumn,
  type TableColumnPinning,
  type TableColumnState,
  Tooltip,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import type { DragEvent, ReactElement } from 'react'
import { useTableScroll } from '#shared/ui/useTableScroll'
import {
  type CrystalCell,
  EQUIPMENT_SLOTS,
  type EquipmentBoardRow,
  type EquipmentCharacter,
  HOLDING_RARITIES,
  type HoldingCell
} from '#entities/adventure-guild'
import { oathItemIconOf, useOathCatalog } from '#entities/catalog'
import {
  characterImageUrl,
  displayJobName,
  ItemIcon,
  itemRarityOfGrade,
  Portrait,
  raritySolidOfName
} from '#entities/character'
import { type ColumnSettingItem, reorderColumnIds } from '#shared/ui/table-column-layout'
import { ListBox } from '#shared/ui/ListBox'
import {
  ColumnDragGrip,
  ColumnResizeHandle,
  TableColumnSettings
} from '#shared/ui/TableColumnSettings'
import {
  type ColumnSettingsTable,
  preventTouchHeaderDrag,
  useTableColumnSettingsViewport
} from '#shared/ui/table-column-resize'
import { STICKY_HEAD, STICKY_HEAD_CELL } from './sticky-head'
import {
  DEFAULT_EQUIPMENT_ORDER,
  defaultEquipmentColumnLayout,
  type EquipmentColumnLayout,
  EQUIPMENT_CHARACTER_SIZE,
  EQUIPMENT_SLOT_SIZE,
  hasEquipmentLayoutChanges
} from './equipment-layout'

const LOADING_ROWS = 4
const SLOT_CELL = 'px-0 text-center'
const EQUIPMENT_PLACEHOLDERS = Array.from({ length: LOADING_ROWS }, () => null)
const EQUIPMENT_COLUMN_MIME = 'application/x-dfragon-equipment-column'

function equipmentSettingItems(layout: EquipmentColumnLayout): ColumnSettingItem[] {
  const pinnedLeft = new Set(layout.columnPinning.left)

  return layout.columnOrder.map((id) => {
    const isCharacter = id === 'character'
    const label = isCharacter ? '캐릭터' : id
    const visible = isCharacter || layout.columnVisibility[id] !== false
    const pinned = pinnedLeft.has(id)

    return {
      id,
      label,
      visible,
      canHide: !isCharacter,
      canReorder: !isCharacter,
      pinned
    }
  })
}

function CharacterIdentity({ character }: { character: EquipmentCharacter }): React.JSX.Element {
  const image = characterImageUrl(character)
  const job = displayJobName(character, character.role)

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="portrait portrait-sm">
        <Portrait src={image} jobName={character.jobName} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <Link
          to="/c/$serverId/$characterId"
          params={{ serverId: character.serverId, characterId: character.characterId }}
          className="link min-w-0 truncate text-sm font-semibold text-fg"
        >
          {character.characterName}
        </Link>
        {job != null && <span className="min-w-0 truncate text-xs text-fg-subtle">{job}</span>}
      </span>
    </div>
  )
}

function RarityCountTooltip({
  cell,
  children
}: {
  cell: HoldingCell
  children: ReactElement
}): React.JSX.Element {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={0} closeDelay={0} render={children} />
      <Tooltip.Popup side="bottom" sideOffset={8}>
        <dl className="tooltip-card tooltip-card-section min-w-[120px]">
          {cell.rarityCounts.map(({ rarity, count }) => (
            <div key={rarity} className="tooltip-card-row">
              <dt className={raritySolidOfName(rarity)}>{rarity}</dt>
              <dd className="m-0 num text-fg-muted">{`${formatNumber(count)}개`}</dd>
            </div>
          ))}
        </dl>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function HoldingIcon({
  cell,
  src
}: {
  cell: HoldingCell | null
  src?: string | null
}): React.JSX.Element | null {
  if (cell === null) {
    return null
  }

  return (
    <RarityCountTooltip cell={cell}>
      <span
        role="img"
        tabIndex={0}
        aria-label={`${cell.rarity} ${cell.itemName}`}
        className="relative inline-block align-middle focus-ring"
      >
        {/* 서약 본체는 Neople 그림이 없어 실패한 뒤 카탈로그 그림이 오므로, src가 바뀌면 실패 상태를 버리고 다시 그린다. */}
        <ItemIcon
          key={src ?? cell.itemId}
          itemId={cell.itemId}
          src={src}
          rarity={itemRarityOfGrade(cell.rarity)}
        />
        {cell.extraCount > 0 && (
          <span className="absolute -right-2 -bottom-1 flex h-4 min-w-4 items-center justify-center rounded-badge border border-line bg-canvas px-1 num text-2xs text-fg-muted">
            {`+${formatNumber(cell.extraCount)}`}
          </span>
        )}
      </span>
    </RarityCountTooltip>
  )
}

function EquipmentCharacterHeader({
  column,
  headingClass,
  onTogglePin
}: {
  column: TableColumnState
  headingClass: string
  onTogglePin: (pinned: boolean) => void
}): React.JSX.Element {
  const pinned = column.pinned === 'left'
  const pinnedAttr = column.pinned || undefined
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const edgeAttr = isEdge ? 'true' : undefined
  const headerClass =
    headingClass !== '' && pinned && isEdge
      ? 'md:border-b-0 md:shadow-[1px_0_var(--color-line-strong),inset_0_-1px_0_var(--color-line)]'
      : headingClass
  const pinLabel = pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'
  const resizableAttr = column.canResize ? 'true' : undefined
  const resizingAttr = column.isResizing ? 'true' : undefined

  function handlePin(): void {
    onTogglePin(pinned)
  }

  return (
    <th
      scope="col"
      className={headerClass}
      data-pinned={pinnedAttr}
      data-pinned-edge={edgeAttr}
      style={column.pinStyle}
      data-resizable={resizableAttr}
      data-resizing={resizingAttr}
    >
      <div className="table-col-heading justify-between">
        <span>캐릭터</span>
        <IconButton
          size="sm"
          type="button"
          aria-label={pinLabel}
          title={pinLabel}
          pressed={pinned}
          icon={<PinIcon filled={pinned} />}
          onClick={handlePin}
        />
      </div>
      <ColumnResizeHandle column={column} label="캐릭터" />
    </th>
  )
}

function EquipmentSlotHeader({
  column,
  slot,
  headingClass,
  onMoveColumn
}: {
  column: TableColumnState
  slot: string
  headingClass: string
  onMoveColumn: (fromId: string, toId: string) => void
}): React.JSX.Element {
  const resizableAttr = column.canResize ? 'true' : undefined
  const resizingAttr = column.isResizing ? 'true' : undefined

  function handleDragOver(event: DragEvent<HTMLTableCellElement>): void {
    if (column.canReorder) {
      event.preventDefault()
    }
  }

  function handleDrop(event: DragEvent<HTMLTableCellElement>): void {
    if (!column.canReorder) {
      return
    }

    event.preventDefault()
    const fromId = event.dataTransfer.getData(EQUIPMENT_COLUMN_MIME)
    if (fromId !== '') {
      onMoveColumn(fromId, slot)
    }
  }

  return (
    <th
      scope="col"
      className={`${SLOT_CELL} ${headingClass}`}
      data-resizable={resizableAttr}
      data-resizing={resizingAttr}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="table-col-heading justify-center">
        {column.canReorder && <ColumnDragGrip columnId={slot} mimeType={EQUIPMENT_COLUMN_MIME} />}
        {/* 900px 미만에서는 칸이 좁아 부위 이름이 겹치므로 숨긴다. */}
        <span className="max-md:hidden">{slot}</span>
      </div>
      <ColumnResizeHandle column={column} label={slot} />
    </th>
  )
}

function useEquipmentTable(
  rows: readonly (EquipmentBoardRow | null)[],
  activeLayout: EquipmentColumnLayout,
  headingClass: string,
  onLayoutChange?: (layout: EquipmentColumnLayout) => void
) {
  function updateLayout(patch: Partial<EquipmentColumnLayout>): void {
    onLayoutChange?.({ ...activeLayout, ...patch })
  }

  function handleVisibilityChange(columnVisibility: Record<string, boolean>): void {
    updateLayout({ columnVisibility })
  }

  function handleOrderChange(columnOrder: string[]): void {
    updateLayout({ columnOrder })
  }

  function handleSizingChange(columnSizing: Record<string, number>): void {
    updateLayout({ columnSizing })
  }

  function handlePinningChange(pinning: TableColumnPinning): void {
    const left = pinning.left !== undefined ? [...pinning.left] : []
    const right = pinning.right !== undefined ? [...pinning.right] : []
    updateLayout({ columnPinning: { left, right } })
  }

  function handleTogglePin(pinned: boolean): void {
    if (pinned) {
      handlePinningChange({ left: [], right: [] })

      return
    }

    handlePinningChange({ left: ['character'], right: [] })
  }

  function handleMoveColumn(fromId: string, toId: string): void {
    const nextOrder = reorderColumnIds(
      activeLayout.columnOrder,
      DEFAULT_EQUIPMENT_ORDER,
      fromId,
      toId
    )
    handleOrderChange(nextOrder)
  }

  const slotColumns = EQUIPMENT_SLOTS.map(
    (slot): TableColumn<EquipmentBoardRow | null> => ({
      id: slot,
      col: <col />,
      size: 64,
      ...EQUIPMENT_SLOT_SIZE,
      enableHiding: true,
      enableReordering: true,
      enablePinning: false,
      header: (column) => (
        <EquipmentSlotHeader
          column={column}
          slot={slot}
          headingClass={headingClass}
          onMoveColumn={handleMoveColumn}
        />
      ),
      cell: (row) => (
        <td className={SLOT_CELL} data-slot={slot}>
          {row !== null ? (
            <HoldingIcon cell={row.slots.find((entry) => entry.slot === slot)?.cell ?? null} />
          ) : (
            <span className="skeleton inline-block size-game-icon rounded-icon align-middle" />
          )}
        </td>
      )
    })
  )

  return useDataTable({
    data: rows,
    getRowId: (row, index) => {
      const id = row?.character.characterId

      if (id == null) {
        return String(index)
      }

      return id
    },
    enableColumnResizing: onLayoutChange !== undefined,
    columnVisibility: activeLayout.columnVisibility,
    onColumnVisibilityChange: onLayoutChange !== undefined ? handleVisibilityChange : undefined,
    columnOrder: activeLayout.columnOrder,
    onColumnOrderChange: onLayoutChange !== undefined ? handleOrderChange : undefined,
    columnSizing: activeLayout.columnSizing,
    onColumnSizingChange: onLayoutChange !== undefined ? handleSizingChange : undefined,
    columnPinning: activeLayout.columnPinning,
    onColumnPinningChange: onLayoutChange !== undefined ? handlePinningChange : undefined,
    columns: [
      {
        id: 'character',
        col: <col className="w-[232px]" />,
        size: 232,
        ...EQUIPMENT_CHARACTER_SIZE,
        enableHiding: false,
        enableReordering: false,
        enablePinning: true,
        header: (column) => (
          <EquipmentCharacterHeader
            column={column}
            headingClass={headingClass}
            onTogglePin={handleTogglePin}
          />
        ),
        cell: (row) => (
          <td className="py-0">
            {row !== null ? (
              <CharacterIdentity character={row.character} />
            ) : (
              <div className="flex items-center gap-3">
                <span className="skeleton portrait-sm rounded-portrait" />
                <span className="skeleton-text w-[88px]" />
              </div>
            )}
          </td>
        )
      },
      ...slotColumns
    ]
  })
}

function EquipmentTable({
  rows,
  layout: activeLayout,
  onLayoutChange,
  renderTable
}: {
  rows: readonly (EquipmentBoardRow | null)[]
  layout: EquipmentColumnLayout
  onLayoutChange?: (layout: EquipmentColumnLayout) => void
  renderTable?: (content: React.JSX.Element, resize: ColumnSettingsTable) => React.JSX.Element
}): React.JSX.Element {
  const { viewportRef, getHeader } = useTableColumnSettingsViewport()
  const { onMeasure, scrollable } = useTableScroll()
  const loading = onLayoutChange === undefined
  const sticky = !loading && !scrollable
  const headingClass = sticky ? STICKY_HEAD_CELL : ''
  const table = useEquipmentTable(rows, activeLayout, headingClass, onLayoutChange)

  const hasResized = Object.keys(activeLayout.columnSizing).some(
    (id) => activeLayout.columnVisibility[id] !== false
  )
  const pinnedAttr = table.hasPinnedColumns ? 'true' : undefined
  let minWidth = 0
  let maxWidth = 0
  for (const column of table.visibleColumns) {
    const width = column.id === 'character' ? column.size : table.columnSizing[column.id]
    minWidth += width ?? column.minSize
    maxWidth += width ?? column.maxSize
  }
  const tableStyle = {
    width: `clamp(${minWidth}px, 100%, ${maxWidth}px)`,
    minWidth: hasResized ? table.totalWidth : undefined
  }
  const wrapperClass = loading ? undefined : 'table-layout-controls max-sm:hidden'
  const busy = loading ? 'true' : undefined
  const stickyHead = sticky
    ? 'bg-canvas md:sticky md:top-(--sticky-head-top,0px) md:z-[3]'
    : undefined

  const content = (
    <TableScroll
      enabled={scrollable}
      onMeasure={onMeasure}
      render={
        <div
          ref={viewportRef}
          className={wrapperClass}
          aria-busy={busy}
          onDragStartCapture={loading ? undefined : preventTouchHeaderDrag}
        />
      }
    >
      <table className="table table-fixed" data-pinned={pinnedAttr} style={tableStyle}>
        {table.colgroup}
        <thead className={stickyHead}>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id} aria-hidden={busy}>
              {row.cells}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )

  if (renderTable !== undefined) {
    return renderTable(content, { table, getHeader })
  }

  return content
}

function EquipmentList({ rows }: { rows: readonly EquipmentBoardRow[] }): React.JSX.Element {
  return (
    <ul className="m-0 list-none p-0 sm:hidden">
      {rows.map(({ character, slots }) => (
        <li
          key={character.characterId}
          className="flex flex-col gap-3 border-t border-line px-4 py-3 first:border-t-0"
        >
          <CharacterIdentity character={character} />
          <dl className="m-0 grid grid-cols-6 gap-x-1 gap-y-2">
            {slots.map(({ slot, cell }) => (
              <div key={slot} className="flex flex-col items-center gap-1">
                <dt className="text-xs text-fg-subtle">{slot}</dt>
                <dd className="m-0 flex size-game-icon">
                  <HoldingIcon cell={cell} />
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  )
}

export function EquipmentSection({
  rows,
  layout,
  onLayoutChange
}: {
  rows: readonly EquipmentBoardRow[]
  layout: EquipmentColumnLayout
  onLayoutChange: (layout: EquipmentColumnLayout) => void
}): React.JSX.Element {
  function handleToggleVisibility(id: string, visible: boolean): void {
    onLayoutChange({
      ...layout,
      columnVisibility: { ...layout.columnVisibility, [id]: visible }
    })
  }

  function handleMoveColumn(fromId: string, toId: string): void {
    const columnOrder = reorderColumnIds(layout.columnOrder, DEFAULT_EQUIPMENT_ORDER, fromId, toId)
    onLayoutChange({ ...layout, columnOrder })
  }

  function handleReset(): void {
    onLayoutChange(defaultEquipmentColumnLayout())
  }

  function renderTable(
    content: React.JSX.Element,
    resizeTable: ColumnSettingsTable
  ): React.JSX.Element {
    return (
      <ListBox
        name="장비"
        actions={
          <div className="max-sm:hidden">
            <TableColumnSettings
              items={equipmentSettingItems(layout)}
              resizeTable={resizeTable}
              hasChanges={hasEquipmentLayoutChanges(layout)}
              onToggleVisibility={handleToggleVisibility}
              onMoveColumn={handleMoveColumn}
              onReset={handleReset}
            />
          </div>
        }
      >
        {content}
        <EquipmentList rows={rows} />
      </ListBox>
    )
  }

  return (
    <EquipmentTable
      rows={rows}
      layout={layout}
      onLayoutChange={onLayoutChange}
      renderTable={renderTable}
    />
  )
}

export function EquipmentSkeleton({
  layout
}: {
  layout?: EquipmentColumnLayout
}): React.JSX.Element {
  return (
    <EquipmentTable
      rows={EQUIPMENT_PLACEHOLDERS}
      layout={layout ?? defaultEquipmentColumnLayout()}
    />
  )
}

function CrystalCount({ crystal }: { crystal: CrystalCell | null }): React.JSX.Element | null {
  if (crystal === null) {
    return null
  }

  const rarity = itemRarityOfGrade(crystal.rarity)

  return (
    <span
      role="img"
      aria-label={`${crystal.itemName} ${formatNumber(crystal.count)}개`}
      className="inline-flex items-center gap-1 align-middle"
    >
      <ItemIcon itemId={crystal.itemId} rarity={rarity} />
      <span className="num text-xs text-fg-muted">{`+${formatNumber(crystal.count)}`}</span>
    </span>
  )
}

function useOathIconOf(): (cell: HoldingCell) => string | null {
  const catalog = useOathCatalog()
  const loaded = catalog.status === 'success' ? catalog.value : null

  return (cell) => {
    if (loaded === null) {
      return null
    }

    const rarity = itemRarityOfGrade(cell.rarity)
    const item = { itemId: cell.itemId, itemName: cell.itemName, rarity }

    return oathItemIconOf(loaded, item)
  }
}

export function OathSection({ rows }: { rows: readonly EquipmentBoardRow[] }): React.JSX.Element {
  const oathIconOf = useOathIconOf()

  const crystalColumns = HOLDING_RARITIES.map(
    (rarity, index): TableColumn<EquipmentBoardRow> => ({
      id: rarity,
      col: <col className="w-[76px] sm:w-[112px]" />,
      header: (
        <th scope="col" className={STICKY_HEAD_CELL}>
          {`${rarity} 결정`}
        </th>
      ),
      cell: ({ crystals }) => (
        <td>
          <CrystalCount crystal={crystals[index] ?? null} />
        </td>
      )
    })
  )

  const table = useDataTable({
    data: rows,
    getRowId: ({ character }) => character.characterId,
    columns: [
      {
        id: 'character',
        col: <col className="sm:w-[232px]" />,
        header: (
          <th scope="col" className={STICKY_HEAD_CELL}>
            캐릭터
          </th>
        ),
        cell: ({ character }) => (
          <td className="py-0">
            <CharacterIdentity character={character} />
          </td>
        )
      },
      {
        id: 'oath',
        col: <col className="max-sm:w-12" />,
        header: (
          <th scope="col" className={STICKY_HEAD_CELL}>
            서약
          </th>
        ),
        cell: ({ oath }) => (
          <td>
            <HoldingIcon cell={oath} src={oath !== null ? oathIconOf(oath) : null} />
          </td>
        )
      },
      ...crystalColumns
    ]
  })

  return (
    <ListBox name="서약">
      <table className="table table-fixed max-sm:[&_:is(th,td):not(:first-child)]:px-1">
        {table.colgroup}
        <thead className={STICKY_HEAD}>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </ListBox>
  )
}
