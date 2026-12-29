import {
  MotionChevron,
  IconButton,
  PinIcon,
  type TableColumn,
  type TableColumnPinning,
  type TableColumnState,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { AdventureLink } from './AdventureLink'
import { type CSSProperties, type DragEvent, type ReactNode, useLayoutEffect, useRef } from 'react'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  DEFAULT_CHARACTER_MAX_WIDTH,
  defaultColumnWidths,
  reorderColumnIds
} from '#shared/ui/table-column-layout'
import { useTableScroll } from '#shared/ui/useTableScroll'
import { SortableHeading } from '#shared/ui/SortableHeading'
import { ColumnDragGrip, ColumnResizeHandle } from '#shared/ui/TableColumnSettings'
import {
  type ColumnSettingsTable,
  preventTouchHeaderDrag,
  useTableColumnSettingsViewport
} from '#shared/ui/table-column-resize'
import type { CharacterPage, ListScore } from '#entities/character'
import type { StoredCharacter } from '#entities/ranking'
import { CharacterCell, type CharacterCellCharacter } from './CharacterCell'
import { CharacterMetric } from './CharacterMetric'
import { RankNumber } from './RankNumber'
import { ScoreLine, ScoreValue } from './ScoreValue'
import {
  type CharacterTableColumnLayout,
  defaultCharacterColumnLayout,
  FAME_COLUMN,
  RANK_COLUMN,
  RANKING_COLUMN_SIZES,
  SCORE_COLUMN
} from './table-columns'

export type CharacterTableRow = CharacterCellCharacter &
  Pick<StoredCharacter, 'fame' | 'guildId' | 'guildName'> & {
    adventureName: string | null
    rank?: number
    score?: ListScore
  }

export type CharacterTableAction = {
  render: (row: CharacterTableRow) => ReactNode
}

export type Affiliation = 'adventure' | 'guild'

export type ScorePlacement = 'column' | 'belowFame'

export type SortedColumn = 'fame' | 'score'

export type CharacterTableDetail<Row> = {
  name: string
  render: (row: Row) => ReactNode
}

const RANKING_COLUMN_MIME = 'application/x-dfragon-ranking-column'
const CHARACTER_WITH_ADVENTURE_MAX_WIDTH = 420

// 초상화가 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다.
const PORTRAIT_CELL = 'py-0'
// 모험단, 길드 이름도 캐릭터 이름처럼 12바이트 제한이라고 보고 한글 6자가 다 들어가게 잡는다.
const AFFILIATION_COLUMN = 'w-[128px]'
const DETAIL_COLUMN = 'w-[160px] max-sm:hidden'
// 두 줄 값도 행을 48px보다 높이지 않게 초상화 칸처럼 위아래 여백을 두지 않는다.
const DETAIL_CELL = 'py-0 max-sm:hidden'

// 600px 미만에서는 명성, 점수, 모험단, 길드 열을 숨기고 명성과 점수를 캐릭터 칸 둘째 줄에 둔다.
const WIDE_ONLY = 'max-sm:hidden'

const ALL_AFFILIATIONS: readonly Affiliation[] = ['adventure', 'guild']
const AFFILIATION_HEADINGS: Record<Affiliation, string> = { adventure: '모험단', guild: '길드' }

function useRankingColumnSizes(
  configurable: boolean,
  visibility: Record<string, boolean>,
  defaultCharacterMax: number
) {
  const { frameWidth, onMeasure } = useTableScroll()

  const visible = Object.entries(RANKING_COLUMN_SIZES)
    .filter(([id]) => visibility[id] !== false)
    .map(([id, column]) => ({
      id,
      ...column,
      maxSize: id === 'character' ? defaultCharacterMax : column.maxSize
    }))
  const widths = defaultColumnWidths(frameWidth, visible)
  const limit = visible.reduce(
    (remaining, column) => (column.id === 'character' ? remaining : remaining - column.minSize),
    frameWidth
  )

  function columnProps(id: keyof typeof RANKING_COLUMN_SIZES, className: string) {
    if (!configurable) {
      if (id === 'character') {
        const style = { '--character-width': `${defaultCharacterMax}px` } as CSSProperties

        return {
          col: (
            <col
              className={`${className} @min-[960px]/characters:w-(--character-width)`}
              style={style}
            />
          )
        }
      }

      return { col: <col className={`${className} @min-[960px]/characters:w-auto`} /> }
    }

    const column = RANKING_COLUMN_SIZES[id]
    const size = widths[id] ?? column.size
    const maxSize = id === 'character' ? Math.max(340, limit) : column.maxSize

    return {
      ...column,
      size,
      maxSize,
      col: <col className={className} style={{ width: widths[id] }} />
    }
  }

  return { onMeasure, frameWidth, columnProps }
}

function defaultPinLeftOf(pinCharacter: boolean, ranked: boolean): string[] {
  if (!pinCharacter) {
    return []
  }

  if (ranked) {
    return ['rank', 'character']
  }

  return ['character']
}

export function CharacterTable<Row extends CharacterTableRow>({
  rows,
  ranked = true,
  rankOnNarrow = true,
  detail,
  action,
  trailing,
  loadingRows,
  affiliations = ALL_AFFILIATIONS,
  adventureBesideName = false,
  scorePlacement,
  sortedBy,
  onSortChange,
  characterPage,
  pinCharacter = false,
  configurableColumns = false,
  columnLayout,
  onColumnLayoutChange,
  renderTable
}: {
  rows: readonly Row[]
  ranked?: boolean
  rankOnNarrow?: boolean
  scorePlacement?: ScorePlacement
  sortedBy?: SortedColumn
  onSortChange?: (column: SortedColumn) => void
  detail?: CharacterTableDetail<Row>
  action?: CharacterTableAction
  trailing?: ReactNode
  loadingRows?: number
  affiliations?: readonly Affiliation[]
  adventureBesideName?: boolean
  characterPage?: CharacterPage
  pinCharacter?: boolean
  configurableColumns?: boolean
  columnLayout?: CharacterTableColumnLayout
  onColumnLayoutChange?: (layout: CharacterTableColumnLayout) => void
  renderTable?: (content: React.JSX.Element, resize: ColumnSettingsTable) => React.JSX.Element
}): React.JSX.Element {
  const rankClass = rankOnNarrow ? '' : WIDE_ONLY
  const defaultPinLeft = defaultPinLeftOf(pinCharacter, ranked)
  const defaultOrder = [
    ...(ranked ? ['rank'] : []),
    'character',
    ...(detail != null ? ['detail'] : []),
    'fame',
    ...(scorePlacement === 'column' ? ['score'] : []),
    ...affiliations,
    ...(action != null ? ['action'] : [])
  ]
  const activeLayout =
    configurableColumns && columnLayout !== undefined
      ? columnLayout
      : defaultCharacterColumnLayout(defaultOrder, defaultPinLeft)
  const isConfigurable = configurableColumns && onColumnLayoutChange !== undefined
  const { onMeasure, frameWidth, columnProps } = useRankingColumnSizes(
    isConfigurable,
    activeLayout.columnVisibility,
    adventureBesideName ? CHARACTER_WITH_ADVENTURE_MAX_WIDTH : DEFAULT_CHARACTER_MAX_WIDTH
  )
  const { viewportRef, getHeader } = useTableColumnSettingsViewport()
  const clampedCharacterWidth = useRef<{ saved: number; displayed: number } | null>(null)

  function updateLayout(patch: Partial<CharacterTableColumnLayout>): void {
    onColumnLayoutChange?.({ ...activeLayout, ...patch })
  }

  function handleVisibilityChange(columnVisibility: Record<string, boolean>): void {
    updateLayout({ columnVisibility })
  }

  function handleOrderChange(columnOrder: string[]): void {
    updateLayout({ columnOrder })
  }

  function handleSizingChange(columnSizing: Record<string, number>): void {
    const original = clampedCharacterWidth.current
    if (original !== null && columnSizing.character === original.displayed) {
      updateLayout({ columnSizing: { ...columnSizing, character: original.saved } })

      return
    }

    updateLayout({ columnSizing })
  }

  function handlePinningChange(pinning: TableColumnPinning): void {
    const left = pinning.left !== undefined ? [...pinning.left] : []
    const right = pinning.right !== undefined ? [...pinning.right] : []
    updateLayout({ columnPinning: { left, right } })
  }

  function handleMoveColumn(fromId: string, toId: string): void {
    const nextOrder = reorderColumnIds(activeLayout.columnOrder, defaultOrder, fromId, toId)
    handleOrderChange(nextOrder)
  }

  function toggleCharacterPin(pinned: boolean): void {
    const nextPinning = pinned ? { left: [], right: [] } : { left: defaultPinLeft, right: [] }

    if (isConfigurable) {
      handlePinningChange(nextPinning)

      return
    }

    table.setColumnPinning(nextPinning)
  }

  const affiliationColumns = affiliations.map(
    (affiliation): TableColumn<Row> => ({
      id: affiliation,
      enablePinning: false,
      enableHiding: isConfigurable,
      enableReordering: isConfigurable,
      enableResizing: isConfigurable,
      ...columnProps('adventure', `${AFFILIATION_COLUMN} ${WIDE_ONLY}`),
      header: (column) => (
        <ConfigurableHeading
          column={column}
          label={AFFILIATION_HEADINGS[affiliation]}
          className={`text-center ${WIDE_ONLY}`}
          center
          configurable={isConfigurable}
          onMoveColumn={handleMoveColumn}
        />
      ),
      cell: (row) => (
        <td className={`text-center text-fg-adventure ${WIDE_ONLY}`}>
          <AffiliationLink affiliation={affiliation} character={row} />
        </td>
      )
    })
  )

  const table = useDataTable({
    data: rows,
    getRowId: (row) => `${row.serverId}/${row.characterId}`,
    enableColumnResizing: isConfigurable,
    defaultColumnPinning: isConfigurable ? undefined : { left: defaultPinLeft },
    columnPinning: isConfigurable ? activeLayout.columnPinning : undefined,
    onColumnPinningChange: isConfigurable ? handlePinningChange : undefined,
    columnVisibility: isConfigurable ? activeLayout.columnVisibility : undefined,
    onColumnVisibilityChange: isConfigurable ? handleVisibilityChange : undefined,
    columnOrder: isConfigurable ? activeLayout.columnOrder : undefined,
    onColumnOrderChange: isConfigurable ? handleOrderChange : undefined,
    columnSizing: isConfigurable ? activeLayout.columnSizing : undefined,
    onColumnSizingChange: isConfigurable ? handleSizingChange : undefined,
    columns: [
      ranked && {
        id: 'rank',
        enablePinning: pinCharacter,
        enableHiding: false,
        enableReordering: false,
        enableResizing: false,
        col: <col className={`${RANK_COLUMN} ${rankClass}`} />,
        header: (
          <th scope="col" className={`table-num ${rankClass}`}>
            #
          </th>
        ),
        cell: (row) => (
          <td className={`table-num ${rankClass}`}>
            {row.rank != null && <RankNumber rank={row.rank} />}
          </td>
        )
      },
      {
        id: 'character',
        enablePinning: pinCharacter,
        enableHiding: false,
        enableReordering: false,
        enableResizing: isConfigurable,
        ...columnProps('character', 'max-sm:w-auto!'),
        header: (column) =>
          pinCharacter ? (
            <CharacterTablePinHeader
              column={column}
              ranked={ranked}
              configurable={isConfigurable}
              onTogglePin={toggleCharacterPin}
            />
          ) : (
            <th scope="col">캐릭터</th>
          ),
        cell: (row, _index, column) => {
          const pinStyle = characterPinStyle(column, ranked)

          return (
            <td className={PORTRAIT_CELL} style={pinStyle}>
              <CharacterCell
                character={row}
                adventureName={adventureBesideName ? row.adventureName : null}
                characterPage={characterPage}
                narrowStats={
                  <NarrowStats
                    fame={row.fame}
                    score={row.score}
                    showsScore={scorePlacement != null}
                    adventure={
                      affiliations.includes('adventure') && !adventureBesideName ? row : undefined
                    }
                  />
                }
              />
            </td>
          )
        }
      },
      detail != null && {
        id: 'detail',
        enablePinning: false,
        enableHiding: isConfigurable,
        enableReordering: isConfigurable,
        enableResizing: isConfigurable,
        ...columnProps('detail', DETAIL_COLUMN),
        header: (column) => (
          <ConfigurableHeading
            column={column}
            label={detail.name}
            className={DETAIL_CELL}
            configurable={isConfigurable}
            onMoveColumn={handleMoveColumn}
          />
        ),
        cell: (row) => <td className={DETAIL_CELL}>{detail.render(row)}</td>
      },
      {
        id: 'fame',
        enablePinning: false,
        enableHiding: isConfigurable,
        enableReordering: isConfigurable,
        enableResizing: isConfigurable,
        ...columnProps('fame', `${FAME_COLUMN} ${WIDE_ONLY}`),
        header: (column) => (
          <NumberHeading
            label="명성"
            column="fame"
            columnState={column}
            sortedBy={sortedBy}
            onSortChange={onSortChange}
            className={WIDE_ONLY}
            configurable={isConfigurable}
            onMoveColumn={handleMoveColumn}
          />
        ),
        cell: (row) =>
          scorePlacement === 'belowFame' ? (
            <td className={`table-num py-0 ${WIDE_ONLY}`}>
              <span className="flex flex-col items-end">
                <span className="leading-4">
                  <CharacterMetric kind="fame" value={row.fame} />
                </span>
                <ScoreLine score={row.score} />
              </span>
            </td>
          ) : (
            <td className={`table-num ${WIDE_ONLY}`}>
              <CharacterMetric kind="fame" value={row.fame} />
            </td>
          )
      },
      scorePlacement === 'column' && {
        id: 'score',
        enablePinning: false,
        enableHiding: isConfigurable,
        enableReordering: isConfigurable,
        enableResizing: isConfigurable,
        ...columnProps('score', `${SCORE_COLUMN} ${WIDE_ONLY}`),
        header: (column) => (
          <NumberHeading
            label="점수"
            column="score"
            columnState={column}
            sortedBy={sortedBy}
            onSortChange={onSortChange}
            className={WIDE_ONLY}
            configurable={isConfigurable}
            onMoveColumn={handleMoveColumn}
          />
        ),
        cell: (row) => (
          <td className={`table-num ${WIDE_ONLY}`}>
            <ScoreValue score={row.score} />
          </td>
        )
      },
      ...affiliationColumns,
      action != null && {
        id: 'action',
        enablePinning: false,
        enableHiding: false,
        enableReordering: false,
        enableResizing: false,
        col: <col className="w-[56px]" />,
        header: <th scope="col" />,
        cell: (row) => <td className="text-center">{action.render(row)}</td>
      }
    ]
  })

  const resizingCharacter = table.visibleColumns.some(
    (column) => column.id === 'character' && column.isResizing
  )
  const saved = activeLayout.columnSizing.character
  const displayed = table.columnSizing.character
  useLayoutEffect(() => {
    // 드래그 중에도 매번 저장하므로 시작점으로 돌아올 때까지 제한 전 너비를 보존한다.
    if (resizingCharacter) {
      return
    }

    clampedCharacterWidth.current =
      saved !== undefined && displayed !== undefined && saved > displayed
        ? { saved, displayed }
        : null
  }, [resizingCharacter, saved, displayed])

  const pinnedAttr = table.hasPinnedColumns ? 'true' : undefined
  const autoWidth = frameWidth === 0 && activeLayout.columnSizing.character === undefined
  const tableStyle =
    isConfigurable && table.totalWidth !== undefined
      ? ({ '--table-width': `${table.totalWidth}px` } as CSSProperties)
      : undefined
  const desktopWidthClass = autoWidth
    ? ' sm:min-w-(--table-width)'
    : ' sm:w-(--table-width) sm:min-w-0'
  const widthClass = tableStyle !== undefined ? desktopWidthClass : ''
  const dynamicSkeletonRows =
    loadingRows !== undefined && loadingRows > 0
      ? Array.from({ length: loadingRows }, (_, rowIndex) => (
          <tr key={`skeleton-${rowIndex}`} aria-hidden="true">
            {table.visibleColumns.map((column) => (
              <DynamicSkeletonCell
                key={column.id}
                column={column}
                ranked={ranked}
                rankClass={rankClass}
                scorePlacement={scorePlacement}
              />
            ))}
          </tr>
        ))
      : null

  const content = (
    <TableScroll
      onMeasure={isConfigurable ? onMeasure : undefined}
      render={
        <div
          ref={viewportRef}
          className={
            isConfigurable
              ? 'table-layout-controls @container/characters max-sm:data-[scroll-left=false]:[&_[data-pinned-edge]]:shadow-none'
              : '@container/characters max-sm:data-[scroll-left=false]:[&_[data-pinned-edge]]:shadow-none'
          }
          onDragStartCapture={isConfigurable ? preventTouchHeaderDrag : undefined}
        />
      }
    >
      <table
        data-pinned={pinnedAttr}
        style={tableStyle}
        className={`table table-fixed${affiliations.length > 0 ? ' table-wide max-sm:min-w-0' : ''}${widthClass}`}
      >
        {table.colgroup}
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
          {dynamicSkeletonRows}
          {trailing}
        </tbody>
      </table>
    </TableScroll>
  )

  if (renderTable !== undefined) {
    return renderTable(content, { table, getHeader })
  }

  return content
}

function characterPinStyle(
  column: TableColumnState,
  ranked: boolean
): React.CSSProperties | undefined {
  if (column.pinned !== 'left') {
    return undefined
  }

  if (ranked) {
    return { left: '76px' }
  }

  return column.pinStyle
}

function CharacterTablePinHeader({
  column,
  ranked,
  configurable,
  onTogglePin
}: {
  column: TableColumnState
  ranked: boolean
  configurable: boolean
  onTogglePin: (pinned: boolean) => void
}): React.JSX.Element {
  const pinned = column.pinned === 'left'
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const pinLabel = pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'
  const pinnedAttr = column.pinned || undefined
  const edgeAttr = isEdge ? 'true' : undefined
  const resizableAttr = configurable && column.canResize ? 'true' : undefined
  const resizingAttr = configurable && column.isResizing ? 'true' : undefined
  const pinStyle = characterPinStyle(column, ranked)

  function handlePin(): void {
    onTogglePin(pinned)
  }

  return (
    <th
      scope="col"
      data-pinned={pinnedAttr}
      data-pinned-edge={edgeAttr}
      data-resizable={resizableAttr}
      data-resizing={resizingAttr}
      style={pinStyle}
    >
      <div className="flex items-center justify-between gap-1">
        <span>캐릭터</span>
        <span className="max-sm:hidden">
          <IconButton
            size="sm"
            type="button"
            aria-label={pinLabel}
            title={pinLabel}
            pressed={pinned}
            icon={<PinIcon filled={pinned} />}
            onClick={handlePin}
          />
        </span>
      </div>
      {configurable && <ColumnResizeHandle column={column} label="캐릭터" className={WIDE_ONLY} />}
    </th>
  )
}

function ConfigurableHeading({
  column,
  label,
  className,
  center = false,
  configurable,
  onMoveColumn
}: {
  column: TableColumnState
  label: string
  className: string
  center?: boolean
  configurable: boolean
  onMoveColumn: (fromId: string, toId: string) => void
}): React.JSX.Element {
  const resizableAttr = configurable && column.canResize ? 'true' : undefined
  const resizingAttr = configurable && column.isResizing ? 'true' : undefined

  function handleDragOver(event: DragEvent<HTMLTableCellElement>): void {
    if (configurable && column.canReorder) {
      event.preventDefault()
    }
  }

  function handleDrop(event: DragEvent<HTMLTableCellElement>): void {
    if (!configurable || !column.canReorder) {
      return
    }

    event.preventDefault()
    const fromId = event.dataTransfer.getData(RANKING_COLUMN_MIME)
    if (fromId !== '') {
      onMoveColumn(fromId, column.id)
    }
  }

  if (!configurable) {
    return (
      <th scope="col" className={className}>
        {label}
      </th>
    )
  }

  return (
    <th
      scope="col"
      className={className}
      data-resizable={resizableAttr}
      data-resizing={resizingAttr}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className={`table-col-heading${center ? ' justify-center' : ''}`}>
        {column.canReorder && (
          <ColumnDragGrip columnId={column.id} mimeType={RANKING_COLUMN_MIME} />
        )}
        <span>{label}</span>
      </div>
      <ColumnResizeHandle column={column} label={label} />
    </th>
  )
}

function NumberHeading({
  label,
  column,
  columnState,
  sortedBy,
  onSortChange,
  className = '',
  configurable = false,
  onMoveColumn
}: {
  label: string
  column: SortedColumn
  columnState: TableColumnState
  sortedBy: SortedColumn | undefined
  onSortChange: ((column: SortedColumn) => void) | undefined
  className?: string
  configurable?: boolean
  onMoveColumn: (fromId: string, toId: string) => void
}): React.JSX.Element {
  const resizableAttr = configurable && columnState.canResize ? 'true' : undefined
  const resizingAttr = configurable && columnState.isResizing ? 'true' : undefined
  const ariaSort = sortedBy === column ? 'descending' : undefined

  function handleSort(): void {
    onSortChange?.(column)
  }

  function handleDragOver(event: DragEvent<HTMLTableCellElement>): void {
    if (configurable && columnState.canReorder) {
      event.preventDefault()
    }
  }

  function handleDrop(event: DragEvent<HTMLTableCellElement>): void {
    if (!configurable || !columnState.canReorder) {
      return
    }

    event.preventDefault()
    const fromId = event.dataTransfer.getData(RANKING_COLUMN_MIME)
    if (fromId !== '') {
      onMoveColumn(fromId, columnState.id)
    }
  }

  if (!configurable) {
    return (
      <SortableHeading
        label={label}
        direction="descending"
        sorted={sortedBy === column}
        onSort={onSortChange === undefined ? undefined : handleSort}
        className={`table-num ${className}`}
      />
    )
  }

  const heading =
    sortedBy === column ? (
      <span className="inline-flex items-center gap-1 text-fg">
        {label}
        <MotionChevron variant="flip" className="size-icon-sm" />
      </span>
    ) : (
      label
    )

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`table-num ${className}`}
      data-resizable={resizableAttr}
      data-resizing={resizingAttr}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="table-col-heading justify-end">
        {columnState.canReorder && (
          <ColumnDragGrip columnId={columnState.id} mimeType={RANKING_COLUMN_MIME} />
        )}
        {onSortChange !== undefined ? (
          <button
            type="button"
            onClick={handleSort}
            className="inline-flex items-center gap-1 cursor-pointer border-0 bg-transparent p-0 font-inherit text-inherit focus-ring transition-colors hover:text-fg"
          >
            {heading}
          </button>
        ) : (
          heading
        )}
      </div>
      <ColumnResizeHandle column={columnState} label={label} />
    </th>
  )
}

function DynamicSkeletonCell({
  column,
  ranked,
  rankClass,
  scorePlacement
}: {
  column: TableColumnState
  ranked: boolean
  rankClass: string
  scorePlacement: ScorePlacement | undefined
}): React.JSX.Element {
  const pinnedAttr = column.pinned || undefined
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const edgeAttr = isEdge ? 'true' : undefined
  const pinStyle = characterPinStyle(column, ranked)

  if (column.id === 'rank') {
    return (
      <td
        className={rankClass}
        data-pinned={pinnedAttr}
        data-pinned-edge={edgeAttr}
        style={pinStyle}
      >
        <span className="skeleton-text ml-auto w-[12px]" />
      </td>
    )
  }

  if (column.id === 'character') {
    return (
      <td
        className={PORTRAIT_CELL}
        data-pinned={pinnedAttr}
        data-pinned-edge={edgeAttr}
        style={pinStyle}
      >
        <div className="flex items-center gap-3">
          <span className="skeleton portrait-sm rounded-portrait" />
          <span className="skeleton-text w-[88px]" />
        </div>
      </td>
    )
  }

  if (column.id === 'detail') {
    return (
      <td className={DETAIL_CELL}>
        <span className="skeleton-text w-[56px]" />
      </td>
    )
  }

  if (column.id === 'fame') {
    return (
      <td className={WIDE_ONLY}>
        <span className="skeleton-text ml-auto w-[56px]" />
        {scorePlacement === 'belowFame' && <span className="skeleton-text mt-1 ml-auto w-[48px]" />}
      </td>
    )
  }

  if (column.id === 'score') {
    return (
      <td className={WIDE_ONLY}>
        <span className="skeleton-text ml-auto w-[88px]" />
      </td>
    )
  }

  if (column.id === 'adventure' || column.id === 'guild') {
    return (
      <td className={WIDE_ONLY}>
        <span className="skeleton-text mx-auto w-[56px]" />
      </td>
    )
  }

  return <td />
}

function AffiliationLink({
  affiliation,
  character
}: {
  affiliation: Affiliation
  character: CharacterTableRow
}): React.JSX.Element | string {
  if (affiliation === 'adventure') {
    if (character.adventureName == null) {
      return MISSING_VALUE
    }

    return (
      <AdventureLink
        name={character.adventureName}
        serverId={character.serverId}
        characterId={character.characterId}
      />
    )
  }

  if (character.guildName == null) {
    return MISSING_VALUE
  }

  if (character.guildId == null) {
    return character.guildName
  }

  return (
    <Link to="/guilds/$guildId" params={{ guildId: character.guildId }} className="link">
      {character.guildName}
    </Link>
  )
}

export function SkeletonRow({
  ranked = true,
  rankOnNarrow = true,
  detail = false,
  scorePlacement,
  affiliations = ALL_AFFILIATIONS
}: {
  ranked?: boolean
  rankOnNarrow?: boolean
  detail?: boolean
  scorePlacement?: ScorePlacement
  affiliations?: readonly Affiliation[]
}): React.JSX.Element {
  return (
    <tr aria-hidden="true">
      {ranked && (
        <td className={rankOnNarrow ? undefined : WIDE_ONLY}>
          <span className="skeleton-text ml-auto w-[12px]" />
        </td>
      )}
      <td className={PORTRAIT_CELL}>
        <div className="flex items-center gap-3">
          <span className="skeleton portrait-sm rounded-portrait" />
          <span className="skeleton-text w-[88px]" />
        </div>
      </td>
      {detail && (
        <td className={DETAIL_CELL}>
          <span className="skeleton-text w-[56px]" />
        </td>
      )}
      <td className={WIDE_ONLY}>
        <span className="skeleton-text ml-auto w-[56px]" />
        {scorePlacement === 'belowFame' && <span className="skeleton-text mt-1 ml-auto w-[48px]" />}
      </td>
      {scorePlacement === 'column' && (
        <td className={WIDE_ONLY}>
          <span className="skeleton-text ml-auto w-[88px]" />
        </td>
      )}
      {affiliations.map((affiliation) => (
        <td key={affiliation} className={WIDE_ONLY}>
          <span className="skeleton-text mx-auto w-[56px]" />
        </td>
      ))}
    </tr>
  )
}

// 600px 미만에서 캐릭터 칸 둘째 줄에 두는 명성, 점수, 모험단이다. 점수는 색으로 장비, 버프를 구분한다.
export function NarrowStats({
  fame,
  score,
  showsScore = true,
  adventure
}: {
  fame: number | null
  score?: ListScore
  showsScore?: boolean
  adventure?: CharacterTableRow
}): React.JSX.Element {
  return (
    <>
      <CharacterMetric kind="fame" value={fame} />
      {showsScore && (
        <>
          <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
          <ScoreLine score={score} />
        </>
      )}
      {adventure !== undefined && (
        <>
          <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
          <span className="min-w-0 truncate text-fg-adventure">
            <AffiliationLink affiliation="adventure" character={adventure} />
          </span>
        </>
      )}
    </>
  )
}
