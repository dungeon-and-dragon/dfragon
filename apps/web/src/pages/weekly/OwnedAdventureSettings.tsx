import {
  Button,
  Checkbox,
  ConfirmPopover,
  Popover,
  Switch,
  type TableRowSelection,
  TextField,
  TextFieldInput,
  TextFieldLabel,
  useDataTable
} from '@dfragon/ui'
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useState
} from 'react'
import type { OwnedAdventure } from '#entities/account'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import {
  AdventureRosterLabel,
  ROSTER_COMPACT_ONLY,
  ROSTER_VISIBILITY_COLUMN,
  ROSTER_WIDE_ONLY,
  RosterVisibility
} from './AdventureRosterTable'
import { OrderButtons } from './OrderButtons'
import { GroupStatus } from './OwnedGroupStatus'
import type { ManagementSelection } from './OwnedAdventureWorkspace'
import { type OwnedCharacter, characterKey } from './api/owned-management'
import type { AdventureGroup, OwnedAdventureActions } from './api/useOwnedManagement'
import { ADVENTURE_COLORS, requiresVerification } from './owned-roster'
import { type OrderTargets, moveByKey, orderTargets, useOrderDraft } from './useOrderDraft'
import { useUnsavedOrderGuard } from './useUnsavedOrderGuard'

const COLOR_OPTIONS = Object.entries(ADVENTURE_COLORS) as [
  OwnedAdventure['color'],
  (typeof ADVENTURE_COLORS)[OwnedAdventure['color']]
][]
const ADVENTURE_ORDER_DATA = 'application/x-dfragon-adventure-order'
const CHARACTER_ORDER_DATA = 'application/x-dfragon-character-order'

function adventureKey(adventure: OwnedAdventure): string {
  return adventure.adventureId
}

export function OwnedAdventureSettings({
  group,
  adventures,
  actions,
  onNavigate
}: {
  group: AdventureGroup
  adventures: readonly OwnedAdventure[]
  actions: OwnedAdventureActions
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { adventure, roster } = group
  const { adventureId, adventureName } = adventure
  const multipleAdventures = adventures.length > 1
  const blocked = requiresVerification(group)
  const disabled = actions.pending || blocked
  const rows = !blocked ? (roster?.characters ?? []) : []
  const adventureOrder = useOrderDraft(adventures, adventureKey, actions.pending)
  const characterOrder = useOrderDraft(rows, characterKey, actions.pending)
  const hasUnsavedCharacterOrder =
    !blocked && (characterOrder.changed || (roster === undefined && characterOrder.hasDraft))

  const { confirmDiscard, permitNextNavigation } = useUnsavedOrderGuard(
    (multipleAdventures && adventureOrder.changed) || hasUnsavedCharacterOrder
  )

  function back(): void {
    onNavigate({ adventureId })
  }

  function changeDefaultVisible(defaultVisible: boolean): void {
    actions.changeSettings(adventureId, { defaultVisible })
  }

  function changeColor(color: OwnedAdventure['color']): void {
    actions.changeSettings(adventureId, { color })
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
        <div
          className={`grid gap-6 p-4 min-[900px]:p-3${multipleAdventures ? ' md:grid-cols-3' : ''}`}
        >
          {multipleAdventures && (
            <>
              <AliasForm
                key={adventure.alias ?? ''}
                adventure={adventure}
                actions={actions}
                disabled={disabled}
              />
              <fieldset
                className="m-0 flex flex-wrap items-center gap-2 border-0 p-0"
                disabled={disabled}
              >
                <legend className="field-label mb-2">색상</legend>
                {COLOR_OPTIONS.map(([color, option]) => (
                  <ColorChoice
                    key={color}
                    id={adventureId}
                    color={color}
                    label={option.label}
                    style={option.style}
                    checked={adventure.color === color}
                    onChange={changeColor}
                  />
                ))}
              </fieldset>
            </>
          )}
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
          className={`flex flex-wrap items-center gap-3 border-t border-line p-4 min-[900px]:p-3 ${multipleAdventures ? 'justify-between' : 'justify-end'}`}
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
        <div className="section-title">
          <h3>캐릭터 설정</h3>
        </div>
        <GroupStatus group={group} />
        <TeamFlagSettings
          adventureId={adventureId}
          order={characterOrder}
          actions={actions}
          onSaveOrder={saveCharacterOrder}
        />
      </section>
    </>
  )
}

function AliasForm({
  adventure,
  actions,
  disabled
}: {
  adventure: OwnedAdventure
  actions: OwnedAdventureActions
  disabled: boolean
}): React.JSX.Element {
  const [value, setValue] = useState(adventure.alias ?? '')
  const alias = value.trim() || null

  function change(event: ChangeEvent<HTMLInputElement>): void {
    setValue(event.target.value)
  }

  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!disabled && alias !== adventure.alias) {
      actions.changeSettings(adventure.adventureId, { alias })
    }
  }

  return (
    <form className="flex items-end gap-2" onSubmit={save}>
      <div className="min-w-0 grow">
        <TextField size="sm">
          <TextFieldLabel>별명</TextFieldLabel>
          <TextFieldInput
            value={value}
            onChange={change}
            placeholder={adventure.adventureName}
            disabled={disabled}
            maxLength={40}
          />
        </TextField>
      </div>
      <Button size="sm" type="submit" disabled={disabled || alias === adventure.alias}>
        저장
      </Button>
    </form>
  )
}

function ColorChoice({
  id,
  color,
  label,
  style,
  checked,
  onChange
}: {
  id: string
  color: OwnedAdventure['color']
  label: string
  style: string
  checked: boolean
  onChange: (color: OwnedAdventure['color']) => void
}): React.JSX.Element {
  function change(): void {
    onChange(color)
  }

  return (
    <label
      title={label}
      className="relative inline-grid size-6 cursor-pointer place-items-center rounded-full"
    >
      <input
        type="radio"
        name={`adventure-color-${id}`}
        value={color}
        aria-label={label}
        checked={checked}
        onChange={change}
        className="peer absolute inset-0 m-0 size-full opacity-0"
      />
      <span
        aria-hidden="true"
        className="inline-grid size-6 place-items-center rounded-full border-2 border-transparent peer-checked:border-signal peer-focus-visible:outline-2 peer-focus-visible:outline-signal"
      >
        <span className={`size-4 rounded-full ${style}`} />
      </span>
    </label>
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
  const { adventureId } = adventure
  const name = adventure.alias ?? adventure.adventureName
  const color = ADVENTURE_COLORS[adventure.color].style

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
        aria-label={`${name} 순서 변경`}
        className="focus-ring-inset inline-flex min-h-8 min-w-0 cursor-grab items-center gap-1 px-2 text-xs font-semibold"
        onDragStart={drag}
        onDragOver={dragOver}
        onDrop={drop}
        onKeyDown={keyDown}
      >
        <span aria-hidden="true" className="text-fg-muted">
          ⠿
        </span>
        <AdventureRosterLabel name={name} color={color} />
      </button>
      <div className="inline-flex shrink-0 items-center">
        <OrderButtons name={name} targets={targets} disabled={disabled} onMove={move} />
      </div>
    </div>
  )
}

function TeamFlagSettings({
  adventureId,
  order,
  actions,
  onSaveOrder
}: {
  adventureId: string
  order: ReturnType<typeof useOrderDraft<OwnedCharacter>>
  actions: OwnedAdventureActions
  onSaveOrder: () => void
}): React.JSX.Element | null {
  const { ordered: rows, keys, changed, move } = order
  const [rowSelection, setRowSelection] = useState<TableRowSelection>({})
  const selection = rows.filter((row) => rowSelection[characterKey(row)] === true)

  function updateVisibility(visible: boolean): void {
    const targets = selection.map(({ serverId, characterId }) => ({ serverId, characterId }))
    if (selection.length > 0) {
      actions.changeCharactersBatch([{ adventureId, targets }], visible)
    }
  }

  function show(): void {
    updateVisibility(true)
  }

  function hide(): void {
    updateVisibility(false)
  }

  function changeRow(row: OwnedCharacter): void {
    const { serverId, characterId, visible } = row
    actions.changeCharacter(adventureId, { serverId, characterId }, !visible)
  }

  const locked = actions.pending || selection.length === 0
  const table = useDataTable<OwnedCharacter>({
    data: rows,
    getRowId: characterKey,
    enableRowSelection: true,
    rowSelection,
    onRowSelectionChange: setRowSelection,
    columns: [
      {
        id: 'selection',
        col: <col className="w-[44px] @max-[980px]/adventure:w-[40px]" />,
        header: (_column, header) => {
          function handleToggleAll(checked: boolean): void {
            header.toggleAllFilteredRowsSelected(checked)
          }

          return (
            <th scope="col" className="text-center">
              <Checkbox
                aria-label="전체 선택"
                checked={header.isAllFilteredRowsSelected}
                indeterminate={
                  !header.isAllFilteredRowsSelected && header.isSomeFilteredRowsSelected
                }
                disabled={actions.pending}
                onCheckedChange={handleToggleAll}
              />
            </th>
          )
        },
        cell: (row, _index, _column, rowState) => {
          function handleToggleSelected(checked: boolean): void {
            rowState.toggleSelected(checked)
          }

          return (
            <td className="px-0 text-center">
              <Checkbox
                aria-label={`${row.characterName} 선택`}
                checked={rowState.selected}
                disabled={actions.pending}
                onCheckedChange={handleToggleSelected}
              />
            </td>
          )
        }
      },
      {
        id: 'character',
        col: <col />,
        header: <th scope="col">캐릭터</th>,
        cell: (row) => (
          <td className="py-0 @max-[980px]/adventure:px-1">
            <CharacterCell
              character={row}
              hideServer
              stackOnCompact
              narrowStatsClassName={`${ROSTER_COMPACT_ONLY} flex-wrap gap-x-1 gap-y-0`}
              narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
            />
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
            공개 여부
          </th>
        ),
        cell: (row) => {
          function toggleVisibility(): void {
            changeRow(row)
          }

          return (
            <td className="px-0 text-center">
              <RosterVisibility
                characterName={row.characterName}
                visible={row.visible}
                disabled={actions.pending}
                onToggle={toggleVisibility}
              />
            </td>
          )
        }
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
            disabled={actions.pending}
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2">
        <span className="num text-xs font-semibold">{selection.length}명 선택</span>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={locked} onClick={show}>
            공개
          </Button>
          <Button size="sm" disabled={locked} onClick={hide}>
            숨김
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={actions.pending || !changed}
            onClick={onSaveOrder}
          >
            순서 저장
          </Button>
        </div>
      </div>
      <div className="table-scroll @container/adventure">
        <table className="table table-fixed">
          {table.colgroup}
          <thead>{table.header}</thead>
          <tbody>
            {table.rows.map((row) => (
              <FlagRow
                key={row.id}
                id={row.id}
                checked={row.selected}
                disabled={actions.pending}
                onMove={move}
              >
                {row.cells}
              </FlagRow>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function FlagRow({
  id,
  checked,
  disabled,
  onMove,
  children
}: {
  id: string
  checked: boolean
  disabled: boolean
  onMove: (source: string, target: string) => void
  children: ReactNode
}): React.JSX.Element {
  function allowDrop(event: DragEvent<HTMLTableRowElement>): void {
    if (!disabled && event.dataTransfer.types.includes(CHARACTER_ORDER_DATA)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    }
  }

  function drop(event: DragEvent<HTMLTableRowElement>): void {
    if (!disabled) {
      event.preventDefault()
      onMove(event.dataTransfer.getData(CHARACTER_ORDER_DATA), id)
    }
  }

  return (
    <tr aria-selected={checked ? true : undefined} onDragOver={allowDrop} onDrop={drop}>
      {children}
    </tr>
  )
}

function CharacterOrderCell({
  row,
  targets,
  disabled,
  onMove
}: {
  row: OwnedCharacter
  targets: OrderTargets
  disabled: boolean
  onMove: (source: string, target: string) => void
}): React.JSX.Element {
  const key = characterKey(row)

  function drag(event: DragEvent<HTMLButtonElement>): void {
    event.dataTransfer.setData(CHARACTER_ORDER_DATA, key)
    event.dataTransfer.effectAllowed = 'move'
  }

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
          draggable={!disabled}
          disabled={disabled}
          onDragStart={drag}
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
