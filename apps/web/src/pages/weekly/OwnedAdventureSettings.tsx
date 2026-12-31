import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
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
  DotsSixVerticalIcon,
  IconButton,
  ChevronLeftIcon,
  Collapsible,
  MotionChevron,
  Popover,
  Switch,
  TableScroll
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
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { AdventureRosterLabel, ROSTER_COMPACT_ONLY, ROSTER_WIDE_ONLY } from './AdventureRosterTable'
import {
  BulkVisibility,
  VisibilityChips,
  SelectRosterRow,
  SelectRosterRows
} from './RosterVisibility'
import { rosterRowKey, useVisibilityDraft, type VisibilityDraft } from './useVisibilityDraft'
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
  listUnavailable,
  onNavigate
}: {
  group: AdventureGroup
  adventures: readonly OwnedAdventure[]
  actions: OwnedAdventureActions
  listUnavailable: boolean
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const mobile = useMediaQuery('(width < 768px)', {})
  const draft = useVisibilityDraft([group], actions, listUnavailable)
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

  const dirtyCount =
    draft.count +
    Number(multipleAdventures && adventureOrder.changed) +
    Number(hasUnsavedCharacterOrder)
  const { confirmDiscard, permitNextNavigation } = useUnsavedChangesGuard(dirtyCount > 0)
  const canSave =
    dirtyCount > 0 &&
    !actions.pending &&
    !draft.unavailable &&
    (!hasUnsavedCharacterOrder || roster !== undefined)

  function back(): void {
    onNavigate({ adventureId })
  }

  function changeDefaultVisible(defaultVisible: boolean): void {
    actions.changeDefaultVisibility(adventureId, defaultVisible)
  }

  function discard(): void {
    draft.cancel()
    adventureOrder.reset()
    characterOrder.reset()
  }

  async function save(): Promise<void> {
    if (!canSave || (draft.count > 0 && !(await draft.save()))) {
      return
    }

    if (characterOrder.changed) {
      const targets = characterOrder.ordered.map(({ serverId, characterId }) => ({
        serverId,
        characterId
      }))
      if (!(await actions.changeCharacterOrder(adventureId, targets))) {
        return
      }
      characterOrder.reset()
    }

    if (adventureOrder.changed && (await actions.changeOrder(adventureOrder.keys))) {
      adventureOrder.reset()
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
          <IconButton
            size="sm"
            aria-label="주간 현황으로 돌아가기"
            icon={<ChevronLeftIcon />}
            onClick={back}
          />
          <h1 className="flex min-w-0 items-center gap-2">
            <AdventureRosterLabel name={adventureName} color={ADVENTURE_COLORS[adventure.color]} />
            <span className="font-normal text-fg-subtle">설정</span>
          </h1>
          {(!mobile || dirtyCount > 0) && (
            <div
              className="section-title-actions roster-visibility-actions"
              data-dirty={dirtyCount > 0 || undefined}
            >
              {dirtyCount > 0 && (
                <>
                  <span className="num mr-auto text-sm font-semibold md:text-xs md:text-signal">
                    {formatNumber(dirtyCount)}건 변경됨
                  </span>
                  <Button size="sm" variant="ghost" disabled={actions.pending} onClick={discard}>
                    취소
                  </Button>
                </>
              )}
              <Button size="sm" variant="primary" disabled={!canSave} onClick={save}>
                {mobile ? '저장' : '변경 저장'}
              </Button>
            </div>
          )}
        </div>
        <div className="grid divide-y divide-line">
          <label className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium md:px-3">
            새 캐릭터 기본 공개
            <Switch
              aria-label="새 캐릭터 기본 공개"
              checked={adventure.defaultVisible}
              onCheckedChange={changeDefaultVisible}
              disabled={disabled}
            />
          </label>
          {multipleAdventures && (
            <Collapsible.Root className="px-4 py-3 md:px-3">
              <Collapsible.Trigger
                aria-label="모험단 탭 순서"
                className="focus-ring-inset flex w-full cursor-pointer items-center gap-2 text-sm font-medium"
              >
                모험단 탭 순서
                <span className="ml-auto text-xs text-fg-subtle">
                  {formatNumber(adventures.length)}개
                </span>
                <MotionChevron variant="flip" className="size-icon-sm text-fg-subtle" />
              </Collapsible.Trigger>
              <Collapsible.Panel>
                <ul
                  aria-label="모험단 순서"
                  role="list"
                  className="m-0 grid list-none gap-2 p-0 pt-3"
                >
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
              </Collapsible.Panel>
            </Collapsible.Root>
          )}
          <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-3">
            <span className="text-sm text-fg-muted">{adventureName} 연동</span>
            <ConfirmPopover
              title={`${adventureName} 연동을 해제하시겠습니까?`}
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
        </div>
      </section>
      <section className="site-panel overflow-clip">
        <TeamFlagSettings group={group} order={characterOrder} draft={draft} />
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
    <li className="flex items-center gap-1 rounded-control border border-line bg-surface max-sm:p-2">
      <span className="flex min-w-0 flex-1 text-sm font-semibold sm:hidden">
        <AdventureRosterLabel name={adventureName} color={ADVENTURE_COLORS[adventure.color]} />
      </span>
      <button
        type="button"
        draggable={!disabled}
        disabled={disabled}
        aria-label={`${adventureName} 순서 변경`}
        className="focus-ring-inset inline-flex min-h-8 min-w-0 flex-1 cursor-grab items-center gap-1 px-2 text-left text-xs font-semibold max-sm:hidden"
        onDragStart={drag}
        onDragOver={dragOver}
        onDrop={drop}
        onKeyDown={keyDown}
      >
        <DotsSixVerticalIcon className="size-icon-sm shrink-0 text-fg-muted" />
        <AdventureRosterLabel name={adventureName} color={ADVENTURE_COLORS[adventure.color]} />
      </button>
      <div className="inline-flex shrink-0 items-center max-sm:gap-2">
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
  group,
  order,
  draft
}: {
  group: AdventureGroup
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

  const selectedCount = keys.filter((key) => rowSelection[key]).length

  return (
    <>
      <div className="section-title">
        <h2>캐릭터 관리</h2>
        <span className="section-title-count">{formatNumber(rows.length)}명</span>
        {rows.length > 0 && (
          <label className="section-title-actions cursor-pointer text-xs text-fg-muted">
            <SelectRosterRows
              state={{
                filteredRowCount: rows.length,
                isAllFilteredRowsSelected: selectedCount === rows.length,
                isSomeFilteredRowsSelected: selectedCount > 0 && selectedCount < rows.length,
                toggleAllFilteredRowsSelected: selectAll
              }}
              disabled={draft.pending}
              nativeButton
            />
            전체 선택
          </label>
        )}
      </div>
      <GroupStatus group={group} />
      <BulkVisibility
        rows={rows}
        table={{ rowSelection, clearRowSelection: clearSelection }}
        draft={draft}
      />
      {rows.length > 0 && (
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
              onChangeVisibility={draft.change}
              currentVisibility={draft.current}
              onMove={move}
            />
          </fieldset>
        </DragDropProvider>
      )}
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
  onChangeVisibility,
  currentVisibility,
  onMove
}: {
  rows: readonly SettingsCharacter[]
  rowSelection: Record<string, boolean>
  selectRow: (id: string, selected?: boolean) => void
  onChangeVisibility: VisibilityDraft['change']
  currentVisibility: VisibilityDraft['current']
  onMove: (source: string, target: number) => void
}): React.JSX.Element {
  const mobile = useMediaQuery('(width < 768px)', {})
  const observeDropTarget = useRosterDropTargets()
  const targets = useMemo(() => {
    const indices = Array.from({ length: rows.length }, (_, index) => index)

    return indices.map((index) => orderTargets(indices, index))
  }, [rows.length])
  const items = rows.map((character, index) => {
    const id = rosterRowKey(character)
    const props = {
      id,
      character,
      targets: targets[index] ?? {},
      selected: rowSelection[id] === true,
      visibility: currentVisibility(character),
      onSelect: selectRow,
      onChange: onChangeVisibility,
      onMove
    }

    if (mobile) {
      return <CharacterSettingsCard key={id} {...props} />
    }

    return (
      <CharacterSettingsRow
        key={id}
        {...props}
        index={index}
        observeDropTarget={observeDropTarget}
      />
    )
  })

  if (mobile) {
    return (
      <ul
        role="list"
        aria-label="캐릭터 관리"
        className="m-0 grid list-none divide-y divide-line p-0"
      >
        {items}
      </ul>
    )
  }

  return (
    <TableScroll
      render={
        <div className="@container/adventure [&_tr:has([data-visibility=removed])]:opacity-60" />
      }
    >
      <table className="table min-w-[580px] table-fixed">
        <colgroup>
          <col />
          <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />
          <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />
          <col className="w-[196px]" />
          <col className="w-[160px] @max-[980px]/adventure:w-[136px]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">캐릭터</th>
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
        <tbody>{items}</tbody>
      </table>
    </TableScroll>
  )
})

type CharacterControlProps = {
  id: string
  character: SettingsCharacter
  targets: OrderTargets<number>
  selected: boolean
  visibility: CharacterVisibility
  onSelect: (id: string, selected?: boolean) => void
  onChange: VisibilityDraft['change']
  onMove: (source: string, target: number) => void
}

const CharacterSettingsCard = memo(function CharacterSettingsCard({
  id,
  character,
  targets,
  selected,
  visibility,
  onSelect,
  onChange,
  onMove
}: CharacterControlProps): React.JSX.Element {
  function select(checked?: boolean): void {
    onSelect(id, checked)
  }

  function move(target: number): void {
    onMove(id, target)
  }

  return (
    <li
      data-visibility={visibility}
      className={`grid gap-2 px-3 py-3 ${visibility === 'removed' ? 'opacity-60' : ''}`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <SelectRosterRow
          character={character}
          row={{ selected, toggleSelected: select }}
          nativeButton
        />
        <CharacterCell
          character={character}
          hideServer
          stackOnCompact
          narrowStatsClassName="flex-wrap gap-y-0"
          narrowStats={<NarrowStats fame={character.fame} score={character.score} />}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 min-[376px]:pl-6 max-[352px]:[&_.chip]:px-1">
        <VisibilityChips
          character={character}
          visibility={visibility}
          onChange={onChange}
          onSelect={select}
        />
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <OrderButtons
            name={character.characterName}
            targets={targets}
            disabled={false}
            onMove={move}
          />
        </div>
      </div>
    </li>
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
}: CharacterControlProps & {
  index: number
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

  return (
    <tr
      ref={attachRow}
      className={
        'data-[dnd-dragging]:relative data-[dnd-dragging]:z-raised data-[dnd-dragging]:bg-surface ' +
        'data-[dnd-dragging]:outline-1 data-[dnd-dragging]:-outline-offset-1 data-[dnd-dragging]:outline-solid data-[dnd-dragging]:outline-signal ' +
        'transition-none @min-[980px]/adventure:[@media(hover:hover)_and_(pointer:fine)]:group-enabled/character-settings:cursor-grab'
      }
    >
      <td className="py-0 @max-[980px]/adventure:px-1" data-visibility={visibility}>
        <div className="flex min-w-0 items-center gap-2">
          <SelectRosterRow character={character} row={selection} nativeButton />
          <SettingsCharacterCell character={character} />
        </div>
      </td>
      <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
        <CharacterMetric kind="fame" value={character.fame} />
      </td>
      <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
        <ScoreValue score={character.score} />
      </td>
      <td className="px-0 text-center">
        <VisibilityChips
          character={character}
          visibility={visibility}
          onChange={onChange}
          onSelect={selection.toggleSelected}
        />
      </td>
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
      stackOnCompact
      narrowStatsClassName={`${ROSTER_COMPACT_ONLY} flex-wrap gap-x-1 gap-y-0`}
      narrowStats={<NarrowStats fame={character.fame} score={character.score} />}
    />
  )
})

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
          <DotsSixVerticalIcon className="size-icon-sm" />
        </button>
        <div className="flex">
          <OrderButtons name={row.characterName} targets={targets} disabled={false} onMove={move} />
        </div>
      </div>
    </td>
  )
}
