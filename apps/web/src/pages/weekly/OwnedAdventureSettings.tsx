import { Button, ConfirmPopover, Popover, Switch, TableScroll, useDataTable } from '@dfragon/ui'
import {
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useRef
} from 'react'
import type { OwnedAdventure } from '#entities/account'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import {
  AdventureRosterLabel,
  ROSTER_COMPACT_ONLY,
  ROSTER_VISIBILITY_COLUMN,
  ROSTER_WIDE_ONLY,
  type AdventureRosterRow
} from './AdventureRosterTable'
import {
  BulkVisibility,
  RosterVisibility,
  SelectRosterRow,
  SelectRosterRows,
  VisibilityActions
} from './RosterVisibility'
import { rosterRowKey, type VisibilityDraft } from './useVisibilityDraft'
import { OrderButtons } from './OrderButtons'
import { GroupStatus } from './OwnedGroupStatus'
import type { ManagementSelection } from './OwnedAdventureWorkspace'
import { characterKey } from './api/owned-management'
import type { AdventureGroup, OwnedAdventureActions } from './api/useOwnedManagement'
import { ADVENTURE_COLORS, requiresVerification, rosterRows } from './owned-roster'
import { type OrderTargets, moveByKey, orderTargets, useOrderDraft } from './useOrderDraft'
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'

const ADVENTURE_ORDER_DATA = 'application/x-dfragon-adventure-order'
const CHARACTER_ORDER_DATA = 'application/x-dfragon-character-order'
const DESKTOP_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

function adventureKey(adventure: OwnedAdventure): string {
  return adventure.adventureId
}

export function OwnedAdventureSettings({
  group,
  adventures,
  actions,
  draft,
  onNavigate
}: {
  group: AdventureGroup
  adventures: readonly OwnedAdventure[]
  actions: OwnedAdventureActions
  draft: VisibilityDraft
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { adventure, roster } = group
  const { adventureId, adventureName } = adventure
  const multipleAdventures = adventures.length > 1
  const blocked = requiresVerification(group)
  const disabled = actions.pending || blocked
  const rows = rosterRows(group)
  const adventureOrder = useOrderDraft(adventures, adventureKey, actions.pending)
  const characterOrder = useOrderDraft(rows, characterKey, actions.pending)
  const hasUnsavedCharacterOrder =
    !blocked && (characterOrder.changed || (roster === undefined && characterOrder.hasDraft))

  const { confirmDiscard, permitNextNavigation } = useUnsavedChangesGuard(
    (multipleAdventures && adventureOrder.changed) || hasUnsavedCharacterOrder || draft.count > 0
  )

  function back(): void {
    onNavigate({ adventureId })
  }

  function changeDefaultVisible(defaultVisible: boolean): void {
    actions.changeDefaultVisibility(adventureId, defaultVisible)
  }

  async function saveAdventureOrder(): Promise<void> {
    if (adventureOrder.changed && (await actions.changeOrder(adventureOrder.keys))) {
      adventureOrder.reset()
    }
  }

  async function saveCharacterOrder(): Promise<void> {
    const characters = characterOrder.ordered.map(({ serverId, characterId }) => ({
      serverId,
      characterId
    }))
    if (characterOrder.changed && (await actions.changeCharacterOrder(adventureId, characters))) {
      characterOrder.reset()
    }
  }

  async function unlink(): Promise<void> {
    if (!confirmDiscard()) {
      return
    }

    if (!(await actions.unlink(adventureId))) {
      throw new Error('모험단 연동을 해제하지 못했습니다.')
    }
    permitNextNavigation()
    onNavigate({ adventureId: 'all' })
  }

  return (
    <>
      <section className="site-panel">
        <div className="section-title">
          <h2>모험단 설정</h2>
          <span className="truncate text-xs text-fg-subtle">{adventureName}</span>
          <div className="section-title-actions">
            <Button size="sm" onClick={back}>
              관리로 돌아가기
            </Button>
          </div>
        </div>
        <div className="p-4 md:p-3">
          <fieldset className="m-0 flex flex-wrap items-center gap-4 border-0 p-0">
            <legend className="field-label mb-2">새로 추가되는 캐릭터에게 적용할 값</legend>
            <label className="flex items-center gap-2">
              <Switch
                checked={adventure.defaultVisible}
                onCheckedChange={changeDefaultVisible}
                disabled={disabled}
              />{' '}
              공개 여부
            </label>
          </fieldset>
        </div>
        <div
          className={`flex flex-wrap items-center gap-3 border-t border-line p-4 md:p-3 ${multipleAdventures ? 'justify-between' : 'justify-end'}`}
        >
          {multipleAdventures && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="label">모험단 순서</span>
              {adventureOrder.ordered.map((ordered, index) => (
                <AdventureOrderItem
                  key={ordered.adventureId}
                  adventure={ordered}
                  targets={orderTargets(adventureOrder.keys, index)}
                  disabled={actions.pending}
                  onReorder={adventureOrder.move}
                />
              ))}
              <Button
                size="sm"
                variant="primary"
                onClick={saveAdventureOrder}
                disabled={actions.pending || !adventureOrder.changed}
              >
                모험단 순서 저장
              </Button>
            </div>
          )}
          <ConfirmPopover
            title="모험단 연동을 해제하시겠습니까?"
            confirmLabel="연동 해제"
            onConfirm={unlink}
          >
            <Popover.Trigger
              render={<Button size="sm" variant="danger" disabled={actions.pending} />}
            >
              연동 해제
            </Popover.Trigger>
          </ConfirmPopover>
        </div>
      </section>
      <section className="site-panel">
        <div className="section-title flex-wrap max-sm:py-2">
          <h3>캐릭터 설정</h3>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2 max-sm:contents">
            <VisibilityActions draft={draft} />
            {rows.length > 0 && (
              <div className="section-title-actions">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={actions.pending || !characterOrder.changed}
                  onClick={saveCharacterOrder}
                >
                  순서 저장
                </Button>
              </div>
            )}
          </div>
        </div>
        <GroupStatus group={group} />
        <TeamFlagSettings order={characterOrder} draft={draft} />
      </section>
    </>
  )
}

function AdventureOrderItem({
  adventure,
  targets,
  disabled,
  onReorder
}: {
  adventure: OwnedAdventure
  targets: OrderTargets
  disabled: boolean
  onReorder: (source: string, target: string) => void
}): React.JSX.Element {
  const { adventureId, adventureName } = adventure

  function drag(event: DragEvent<HTMLButtonElement>): void {
    event.dataTransfer.setData(ADVENTURE_ORDER_DATA, adventureId)
    event.dataTransfer.effectAllowed = 'move'
  }

  function dragOver(event: DragEvent<HTMLButtonElement>): void {
    if (!disabled && event.dataTransfer.types.includes(ADVENTURE_ORDER_DATA)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }
  }

  function drop(event: DragEvent<HTMLButtonElement>): void {
    if (!disabled) {
      event.preventDefault()
      onReorder(event.dataTransfer.getData(ADVENTURE_ORDER_DATA), adventureId)
    }
  }

  function move(target: string): void {
    onReorder(adventureId, target)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    moveByKey(event, targets, move)
  }

  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-control border border-line bg-surface">
      <button
        type="button"
        draggable={!disabled}
        disabled={disabled}
        aria-label={`${adventureName} 순서 변경`}
        className="focus-ring-inset inline-flex min-h-8 min-w-0 cursor-grab items-center gap-1 px-2 text-xs font-semibold"
        onDragStart={drag}
        onDragOver={dragOver}
        onDrop={drop}
        onKeyDown={keyDown}
      >
        <span aria-hidden="true" className="text-fg-muted">
          ⠿
        </span>
        <AdventureRosterLabel name={adventureName} color={ADVENTURE_COLORS[adventure.color]} />
      </button>
      <div className="inline-flex shrink-0 items-center">
        <OrderButtons name={adventureName} targets={targets} disabled={disabled} onMove={move} />
      </div>
    </div>
  )
}

function TeamFlagSettings({
  order,
  draft
}: {
  order: ReturnType<typeof useOrderDraft<AdventureRosterRow>>
  draft: VisibilityDraft
}): React.JSX.Element | null {
  const { ordered: rows, keys, move } = order
  const table = useDataTable<AdventureRosterRow>({
    data: rows,
    enableRowSelection: true,
    getRowId: rosterRowKey,
    columns: [
      {
        id: 'character',
        col: <col />,
        header: (_, state) => (
          <th scope="col">
            <span className="inline-flex items-center gap-2">
              <SelectRosterRows state={state} disabled={draft.pending} />
              캐릭터
            </span>
          </th>
        ),
        cell: (row, _index, _column, state) => (
          <td className="py-0 @max-[980px]/adventure:px-1">
            <div className="flex min-w-0 items-center gap-2">
              <SelectRosterRow character={row} row={state} draft={draft} />
              <CharacterCell
                character={row}
                hideServer
                stackOnCompact
                narrowStatsClassName={`${ROSTER_COMPACT_ONLY} flex-wrap gap-x-1 gap-y-0`}
                narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
              />
            </div>
          </td>
        )
      },
      {
        id: 'fame',
        col: <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
            명성
          </th>
        ),
        cell: (row) => (
          <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
            <CharacterMetric kind="fame" value={row.fame} />
          </td>
        )
      },
      {
        id: 'score',
        col: <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
            점수
          </th>
        ),
        cell: (row) => (
          <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
            <ScoreValue score={row.score} />
          </td>
        )
      },
      {
        id: 'visibility',
        col: <col className={ROSTER_VISIBILITY_COLUMN} />,
        header: (
          <th scope="col" className="px-0 text-center">
            상태
          </th>
        ),
        cell: (row, _index, _column, state) => (
          <RosterVisibility character={row} row={state} draft={draft} />
        )
      },
      {
        id: 'order',
        col: <col className="w-[160px] @max-[980px]/adventure:w-16" />,
        header: (
          <th scope="col" className="px-0 text-center">
            순서
          </th>
        ),
        cell: (row, index) => (
          <CharacterOrderCell
            row={row}
            targets={orderTargets(keys, index)}
            disabled={draft.pending}
            onMove={move}
          />
        )
      }
    ]
  })

  if (rows.length === 0) {
    return null
  }

  return (
    <>
      <BulkVisibility rows={rows} table={table} draft={draft} />
      <TableScroll
        render={
          <div className="@container/adventure [&_tr:has([data-visibility=removed])]:opacity-60" />
        }
      >
        <table className="table table-fixed">
          {table.colgroup}
          <thead>{table.header}</thead>
          <tbody>
            {table.rows.map((row) => (
              <FlagRow
                key={row.id}
                id={characterKey(row.original)}
                disabled={draft.pending}
                onMove={move}
              >
                {row.cells}
              </FlagRow>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </>
  )
}

function FlagRow({
  id,
  disabled,
  onMove,
  children
}: {
  id: string
  disabled: boolean
  onMove: (source: string, target: string) => void
  children: ReactNode
}): React.JSX.Element {
  const endPreview = useRef<() => void>(undefined)

  useEffect(() => () => endPreview.current?.(), [])

  function prepareDrag(event: PointerEvent<HTMLTableRowElement>): void {
    const row = event.currentTarget
    const handle = row.querySelector<HTMLButtonElement>('[data-character-order-handle]')
    const { target } = event
    const control =
      target instanceof Element ? target.closest('a, button, [role="checkbox"]') : null
    const canDrag =
      !disabled &&
      event.pointerType === 'mouse' &&
      event.button === 0 &&
      window.matchMedia(DESKTOP_POINTER_QUERY).matches &&
      handle !== null &&
      handle.offsetWidth > 0 &&
      (control === null || control === handle)

    row.draggable = canDrag
  }

  function resetDrag(event: SyntheticEvent<HTMLTableRowElement>): void {
    event.currentTarget.draggable = false
  }

  function startDrag(event: DragEvent<HTMLTableRowElement>): void {
    if (event.target !== event.currentTarget) {
      return
    }

    if (disabled || !event.currentTarget.draggable) {
      event.preventDefault()

      return
    }

    event.dataTransfer.setData(CHARACTER_ORDER_DATA, id)
    event.dataTransfer.effectAllowed = 'move'
    endPreview.current = showRowDragPreview(event)
  }

  function allowDrop(event: DragEvent<HTMLTableRowElement>): void {
    if (!disabled && event.dataTransfer.types.includes(CHARACTER_ORDER_DATA)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }
  }

  function drop(event: DragEvent<HTMLTableRowElement>): void {
    if (!disabled && event.dataTransfer.types.includes(CHARACTER_ORDER_DATA)) {
      event.preventDefault()
      onMove(event.dataTransfer.getData(CHARACTER_ORDER_DATA), id)
    }
  }

  const dragCursorClassName = disabled
    ? ''
    : ' @min-[980px]/adventure:[@media(hover:hover)_and_(pointer:fine)]:cursor-grab'

  return (
    <tr
      className={
        'data-[drag-preview]:pointer-events-none data-[drag-preview]:relative data-[drag-preview]:z-raised data-[drag-preview]:bg-surface data-[drag-preview]:transition-none ' +
        'data-[drag-preview]:outline-1 data-[drag-preview]:-outline-offset-1 data-[drag-preview]:outline-solid data-[drag-preview]:outline-signal' +
        dragCursorClassName
      }
      onPointerDownCapture={prepareDrag}
      onPointerUp={resetDrag}
      onPointerCancel={resetDrag}
      onDragStart={startDrag}
      onDragOver={allowDrop}
      onDrop={drop}
      onDragEnd={resetDrag}
    >
      {children}
    </tr>
  )
}

function showRowDragPreview(event: DragEvent<HTMLTableRowElement>): () => void {
  const row = event.currentTarget
  const { ownerDocument } = row
  const image = ownerDocument.createElement('canvas')
  image.width = 1
  image.height = 1
  image.className = 'pointer-events-none fixed top-0 left-0'
  ownerDocument.body.append(image)
  event.dataTransfer.setDragImage(image, 0, 0)

  const pickupOffset = event.clientY - row.getBoundingClientRect().top
  let translation = 0
  row.dataset.dragPreview = ''
  const listeners = new AbortController()
  const { signal } = listeners

  function movePreview(event: globalThis.DragEvent): void {
    const bounds = row.parentElement?.getBoundingClientRect()

    if (bounds === undefined) {
      return
    }

    const { top, height } = row.getBoundingClientRect()
    const originalTop = top - translation
    const previewTop = Math.min(
      bounds.bottom - height,
      Math.max(bounds.top, event.clientY - pickupOffset)
    )
    translation = previewTop - originalTop
    row.style.translate = `0 ${translation}px`
  }

  function endPreview(): void {
    listeners.abort()
    image.remove()
    delete row.dataset.dragPreview
    row.style.removeProperty('translate')
  }

  ownerDocument.addEventListener('dragover', movePreview, { signal })
  ownerDocument.addEventListener('drop', endPreview, { capture: true, signal })
  row.addEventListener('dragend', endPreview, { signal })

  return endPreview
}

function CharacterOrderCell({
  row,
  targets,
  disabled,
  onMove
}: {
  row: AdventureRosterRow
  targets: OrderTargets
  disabled: boolean
  onMove: (source: string, target: string) => void
}): React.JSX.Element {
  const key = characterKey(row)

  function move(target: string): void {
    onMove(key, target)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    moveByKey(event, targets, move)
  }

  return (
    <td className="px-0 text-center">
      <div className="inline-flex items-center">
        <button
          type="button"
          data-character-order-handle
          disabled={disabled}
          onKeyDown={keyDown}
          aria-label={`${row.characterName} 순서 변경`}
          className={`focus-ring-inset btn btn-ghost btn-sm w-8 cursor-grab px-0 ${ROSTER_WIDE_ONLY}`}
        >
          <span aria-hidden="true">⠿</span>
        </button>
        <div className="grid grid-cols-2 @min-[980px]/adventure:flex">
          <OrderButtons
            name={row.characterName}
            targets={targets}
            disabled={disabled}
            onMove={move}
          />
        </div>
      </div>
    </td>
  )
}
