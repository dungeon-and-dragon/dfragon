import { formatNumber } from '@dfragon/lib/number-format'
import { type DragOperation, Modifier, type Plugins } from '@dnd-kit/abstract'
import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers'
import { Accessibility, AutoScroller, type DragDropManager, type Draggable } from '@dnd-kit/dom'
import { RestrictToElement } from '@dnd-kit/dom/modifiers'
import {
  type BeforeDragStartEvent,
  DragDropProvider,
  type DragEndEvent,
  PointerSensor,
  useDragDropManager
} from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import {
  Button,
  ConfirmPopover,
  IconButton,
  Popover,
  Switch,
  TableScroll,
  Tooltip
} from '@dfragon/ui'
import {
  type DragEvent,
  type KeyboardEvent,
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState
} from 'react'
import type { OwnedAdventure } from '#entities/account'
import { displayJobName, isMaxLevel } from '#entities/character'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { AdventureRosterLabel, ROSTER_COMPACT_ONLY, ROSTER_WIDE_ONLY } from './AdventureRosterTable'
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
import type { CharacterVisibility, OwnedCharacter } from './api/owned-management'
import type { AdventureGroup, OwnedAdventureActions } from './api/useOwnedManagement'
import { ADVENTURE_COLORS, requiresVerification } from './owned-roster'
import { type OrderTargets, moveByKey, orderTargets, useOrderDraft } from './useOrderDraft'
import { useRosterDropTargets } from './useRosterDropTargets'
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'

const ADVENTURE_ORDER_DATA = 'application/x-dfragon-adventure-order'
const DESKTOP_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

const CHARACTER_ORDER_HANDLE = '[data-character-order-handle]'
const CHARACTER_ORDER_SENSORS = [
  PointerSensor.configure({
    activatorElements: (source) => [source.element],
    preventActivation(event, source) {
      const { handle } = source
      const { target } = event

      if (
        event.pointerType !== 'mouse' ||
        !(target instanceof Element) ||
        !(handle instanceof HTMLElement) ||
        handle.matches(':disabled') ||
        handle.offsetWidth === 0 ||
        !handle.ownerDocument.defaultView?.matchMedia(DESKTOP_POINTER_QUERY).matches
      ) {
        return true
      }

      const control = target.closest('a, button, [role="checkbox"]')

      return control !== null && control !== handle
    }
  })
]

class RoundCharacterRowPosition extends Modifier {
  apply({ source, transform }: DragOperation<Draggable>) {
    const ratio = source?.element?.ownerDocument.defaultView?.devicePixelRatio ?? 1
    const y = Math.round(transform.y * ratio) / ratio

    return { x: 0, y }
  }
}

const CHARACTER_ORDER_MODIFIERS = [
  RestrictToVerticalAxis,
  RestrictToElement.configure({
    element: ({ source }) => source?.element?.closest('tbody') ?? null
  }),
  RoundCharacterRowPosition
]
const CHARACTER_ORDER_SCROLL = AutoScroller.configure({
  threshold: { x: 0, y: 0.08 },
  acceleration: 10
})

function configureCharacterOrderPlugins(
  defaults: Plugins<DragDropManager>
): Plugins<DragDropManager> {
  // 기본 안내는 Space로 드래그를 시작하라고 하지만, 이 표의 순서 버튼은 화살표 키를 쓴다.
  return [
    ...defaults.filter((plugin) => plugin !== AutoScroller && plugin !== Accessibility),
    CHARACTER_ORDER_SCROLL
  ]
}

function preventCharacterDragWhileSaving(event: BeforeDragStartEvent): void {
  if (event.operation.source?.handle?.matches(':disabled')) {
    event.preventDefault()
  }
}

function adventureKey(adventure: OwnedAdventure): string {
  return adventure.adventureId
}

type SettingsCharacter = OwnedCharacter & { adventureId: string }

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
  const characters = roster?.characters
  const rows = useMemo(
    (): SettingsCharacter[] =>
      blocked ? [] : (characters?.map((character) => ({ ...character, adventureId })) ?? []),
    [adventureId, blocked, characters]
  )
  const adventureOrder = useOrderDraft(adventures, adventureKey, actions.pending)
  const characterOrder = useOrderDraft(rows, rosterRowKey, blocked)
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
        {multipleAdventures && (
          <div className="grid gap-2 border-t border-line p-4 md:p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="label">모험단 순서</h3>
              <Button
                size="sm"
                variant="primary"
                onClick={saveAdventureOrder}
                disabled={actions.pending || !adventureOrder.changed}
              >
                모험단 순서 저장
              </Button>
            </div>
            <ul aria-label="모험단 순서" role="list" className="m-0 grid list-none gap-1 p-0">
              {adventureOrder.ordered.map((ordered, index) => (
                <AdventureOrderItem
                  key={ordered.adventureId}
                  adventure={ordered}
                  targets={orderTargets(adventureOrder.keys, index)}
                  disabled={actions.pending}
                  onReorder={adventureOrder.move}
                />
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end border-t border-line p-4 md:p-3">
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
    <li className="flex items-center gap-1 rounded-control border border-line bg-surface">
      <button
        type="button"
        draggable={!disabled}
        disabled={disabled}
        aria-label={`${adventureName} 순서 변경`}
        className="focus-ring-inset inline-flex min-h-8 min-w-0 flex-1 cursor-grab items-center gap-1 px-2 text-left text-xs font-semibold"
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
        <OrderButtons
          name={adventureName}
          targets={targets}
          disabled={disabled}
          onMove={move}
          adjacentOnly
        />
      </div>
    </li>
  )
}

function TeamFlagSettings({
  order,
  draft
}: {
  order: ReturnType<typeof useOrderDraft<SettingsCharacter>>
  draft: VisibilityDraft
}): React.JSX.Element | null {
  const { ordered: rows, keys, move } = order
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({})

  const selectRow = useCallback((id: string, selected?: boolean): void => {
    setRowSelection((previous) => {
      const next = { ...previous }

      if (selected ?? !previous[id]) {
        next[id] = true
      } else {
        delete next[id]
      }

      return next
    })
  }, [])

  const selectAll = useCallback(
    (selected?: boolean): void => {
      setRowSelection((previous) => {
        const next = { ...previous }
        const nextSelected = selected ?? !keys.every((key) => previous[key])

        for (const key of keys) {
          if (nextSelected) {
            next[key] = true
          } else {
            delete next[key]
          }
        }

        return next
      })
    },
    [keys]
  )

  function clearSelection(): void {
    setRowSelection({})
  }

  function finishCharacterDrag({ canceled, operation }: DragEndEvent): void {
    const { source } = operation

    if (canceled || !isSortable(source) || typeof source.id !== 'string') {
      return
    }

    move(source.id, source.index)
  }

  if (rows.length === 0) {
    return null
  }

  return (
    <>
      <div className="max-sm:hidden">
        <BulkVisibility
          rows={rows}
          table={{ rowSelection, clearRowSelection: clearSelection }}
          draft={draft}
        />
      </div>
      <DragDropProvider
        plugins={configureCharacterOrderPlugins}
        sensors={CHARACTER_ORDER_SENSORS}
        modifiers={CHARACTER_ORDER_MODIFIERS}
        onBeforeDragStart={preventCharacterDragWhileSaving}
        onDragEnd={finishCharacterDrag}
      >
        <CancelCharacterDragWhileSaving pending={draft.pending} />
        <fieldset
          disabled={draft.pending}
          className="group/character-settings m-0 min-w-0 border-0 p-0"
        >
          <CharacterSettingsTable
            rows={rows}
            rowSelection={rowSelection}
            selectRow={selectRow}
            selectAll={selectAll}
            onChangeVisibility={draft.change}
            currentVisibility={draft.current}
            onMove={move}
          />
        </fieldset>
      </DragDropProvider>
    </>
  )
}

function CancelCharacterDragWhileSaving({ pending }: { pending: boolean }): null {
  const manager = useDragDropManager()
  useLayoutEffect(() => {
    if (pending && manager?.dragOperation.status.dragging) {
      manager.actions.stop({ canceled: true })
    }
  }, [manager, pending])

  return null
}

const CharacterSettingsTable = memo(function CharacterSettingsTable({
  rows,
  rowSelection,
  selectRow,
  selectAll,
  onChangeVisibility,
  currentVisibility,
  onMove
}: {
  rows: readonly SettingsCharacter[]
  rowSelection: Record<string, boolean>
  selectRow: (id: string, selected?: boolean) => void
  selectAll: (selected?: boolean) => void
  onChangeVisibility: VisibilityDraft['change']
  currentVisibility: VisibilityDraft['current']
  onMove: (source: string, target: number) => void
}): React.JSX.Element {
  const observeDropTarget = useRosterDropTargets()
  const targets = useMemo(() => {
    const indices = Array.from({ length: rows.length }, (_, index) => index)

    return indices.map((index) => orderTargets(indices, index))
  }, [rows.length])
  const selectedCount = rows.filter((row) => rowSelection[rosterRowKey(row)]).length

  return (
    <TableScroll
      render={
        <div className="@container/adventure [&_tr:has([data-visibility=removed])]:opacity-60" />
      }
    >
      <table className="table table-fixed">
        <colgroup>
          <col />
          <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />
          <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />
          <col className="w-[88px] max-sm:w-[36px] sm:@max-[980px]/adventure:w-[80px]" />
          <col className="w-[160px] @max-[980px]/adventure:w-[136px]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="max-sm:px-1">
              <span className="inline-flex items-center gap-2">
                <span className="max-sm:hidden">
                  <SelectRosterRows
                    state={{
                      filteredRowCount: rows.length,
                      isAllFilteredRowsSelected: selectedCount === rows.length,
                      isSomeFilteredRowsSelected: selectedCount > 0 && selectedCount < rows.length,
                      toggleAllFilteredRowsSelected: selectAll
                    }}
                    disabled={false}
                    nativeButton
                  />
                </span>
                캐릭터
              </span>
            </th>
            <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
              명성
            </th>
            <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
              점수
            </th>
            <th scope="col" className="px-0 text-center">
              상태
            </th>
            <th scope="col" className="px-0 text-center">
              순서
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const id = rosterRowKey(row)

            return (
              <CharacterSettingsRow
                key={id}
                id={id}
                index={index}
                character={row}
                targets={targets[index] ?? {}}
                selected={rowSelection[id] === true}
                visibility={currentVisibility(row)}
                onSelect={selectRow}
                onChange={onChangeVisibility}
                onMove={onMove}
                observeDropTarget={observeDropTarget}
              />
            )
          })}
        </tbody>
      </table>
    </TableScroll>
  )
})

const CharacterSettingsRow = memo(function CharacterSettingsRow({
  id,
  index,
  character,
  targets,
  selected,
  visibility,
  onSelect,
  onChange,
  onMove,
  observeDropTarget
}: {
  id: string
  index: number
  character: SettingsCharacter
  targets: OrderTargets<number>
  selected: boolean
  visibility: CharacterVisibility
  onSelect: (id: string, selected?: boolean) => void
  onChange: VisibilityDraft['change']
  onMove: (source: string, target: number) => void
  observeDropTarget: ReturnType<typeof useRosterDropTargets>
}): React.JSX.Element {
  // 주변 행의 이동 애니메이션은 교차할 때마다 같은 표의 위치를 다시 읽는다.
  const { ref, handleRef, sortable } = useSortable({ id, index, transition: null })
  const attachRow = useCallback(
    (row: HTMLTableRowElement | null) => {
      if (row === null) {
        return
      }

      handleRef(row.querySelector(CHARACTER_ORDER_HANDLE))
      ref(row)
      const stopObserving = observeDropTarget(row, (visible) => {
        sortable.droppable.disabled = !visible
      })

      return () => {
        stopObserving()
        handleRef(null)
        ref(null)
      }
    },
    [ref, handleRef, observeDropTarget, sortable]
  )
  const selection = { selected, toggleSelected: (checked?: boolean) => onSelect(id, checked) }
  const draft = { current: () => visibility, change: onChange, pending: false }

  return (
    <tr
      ref={attachRow}
      className={
        'data-[dnd-dragging]:relative data-[dnd-dragging]:z-raised data-[dnd-dragging]:bg-surface ' +
        'data-[dnd-dragging]:outline-1 data-[dnd-dragging]:-outline-offset-1 data-[dnd-dragging]:outline-solid data-[dnd-dragging]:outline-signal ' +
        'transition-none @min-[980px]/adventure:[@media(hover:hover)_and_(pointer:fine)]:group-enabled/character-settings:cursor-grab'
      }
    >
      <td className="py-0 @max-[980px]/adventure:px-1">
        <div className="flex min-w-0 items-center gap-2 max-sm:gap-1">
          <span className="inline-flex shrink-0 max-sm:hidden">
            <SelectRosterRow character={character} row={selection} draft={draft} nativeButton />
          </span>
          <SettingsCharacterCell character={character} />
        </div>
      </td>
      <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
        <CharacterMetric kind="fame" value={character.fame} />
      </td>
      <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
        <ScoreValue score={character.score} />
      </td>
      <RosterVisibility character={character} row={selection} draft={draft} compact />
      <CharacterOrderCell row={character} targets={targets} onMove={onMove} />
    </tr>
  )
})

const SettingsCharacterCell = memo(function SettingsCharacterCell({
  character
}: {
  character: SettingsCharacter
}): React.JSX.Element {
  return (
    <CharacterCell
      character={character}
      hideServer
      compactDetails={<CharacterDetailsTooltip character={character} />}
      narrowStatsClassName={`${ROSTER_COMPACT_ONLY} max-sm:hidden flex-wrap gap-x-1 gap-y-0`}
      narrowStats={<NarrowStats fame={character.fame} score={character.score} />}
    />
  )
})

function CharacterDetailsTooltip({
  character
}: {
  character: SettingsCharacter
}): React.JSX.Element {
  const job = displayJobName(character, character.role)
  const { level } = character
  const showsLevel = level != null && !isMaxLevel(level)

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <IconButton
            size="sm"
            aria-label={`${character.characterName} 정보 보기`}
            icon={
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" d="M12 11v5m0-8h.01" />
              </svg>
            }
          />
        }
      />
      <Tooltip.Popup>
        <div className="grid gap-1 whitespace-normal text-left">
          <strong className="wrap-anywhere">{character.characterName}</strong>
          {job != null && <span>{job}</span>}
          {showsLevel && <span>{`Lv ${formatNumber(level)}`}</span>}
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
            <dt>명성</dt>
            <dd className="m-0">
              <CharacterMetric kind="fame" value={character.fame} />
            </dd>
            <dt>{character.role === 'buffer' ? '버프 점수' : '장비 점수'}</dt>
            <dd className="m-0">
              <ScoreValue score={character.score} />
            </dd>
          </dl>
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function CharacterOrderCell({
  row,
  targets,
  onMove
}: {
  row: SettingsCharacter
  targets: OrderTargets<number>
  onMove: (source: string, target: number) => void
}): React.JSX.Element {
  const key = rosterRowKey(row)

  function move(target: number): void {
    onMove(key, target)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (!event.currentTarget.matches(':disabled')) {
      moveByKey(event, targets, move)
    }
  }

  return (
    <td className="px-0 text-center max-sm:px-1">
      <div className="inline-flex items-center">
        <button
          type="button"
          data-character-order-handle
          onKeyDown={keyDown}
          aria-label={`${row.characterName} 순서 변경`}
          className={`focus-ring-inset btn btn-ghost btn-sm w-8 cursor-grab px-0 ${ROSTER_WIDE_ONLY}`}
        >
          <span aria-hidden="true">⠿</span>
        </button>
        <div className="flex">
          <OrderButtons name={row.characterName} targets={targets} disabled={false} onMove={move} />
        </div>
      </div>
    </td>
  )
}
