import {
  Button,
  Checkbox,
  ChevronDownIcon,
  ChevronUpIcon,
  ConfirmPopover,
  IconButton,
  Popover,
  Switch,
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
import { GroupStatus } from './OwnedGroupStatus'
import type { ManagementSelection } from './OwnedAdventureWorkspace'
import { type CharacterFlags, type OwnedCharacter, characterKey } from './api/owned-management'
import type { AdventureGroup, OwnedAdventureActions } from './api/useOwnedManagement'
import { ADVENTURE_COLORS, requiresVerification } from './owned-roster'

const COLOR_OPTIONS = Object.entries(ADVENTURE_COLORS) as [
  OwnedAdventure['color'],
  (typeof ADVENTURE_COLORS)[OwnedAdventure['color']]
][]
const ORDER_DATA = 'text/plain'
const CHARACTER_ORDER_DATA = 'application/x-dfragon-character-order'

export function OwnedAdventureSettings({
  group,
  adventures,
  actions,
  onNavigate,
  onDefaultSort
}: {
  group: AdventureGroup
  adventures: readonly OwnedAdventure[]
  actions: OwnedAdventureActions
  onNavigate: (selection: ManagementSelection) => void
  onDefaultSort: () => void
}): React.JSX.Element {
  const { adventure, roster } = group
  const { adventureId, adventureName } = adventure
  const blocked = requiresVerification(group)
  const disabled = actions.pending || blocked
  const rows = !blocked ? (roster?.characters ?? []) : []

  function back(): void {
    onNavigate({ adventureId })
  }

  function changeDefaultVisible(defaultVisible: boolean): void {
    actions.changeSettings(adventureId, { defaultVisible })
  }

  function changeDefaultWeekly(defaultWeekly: boolean): void {
    actions.changeSettings(adventureId, { defaultWeekly })
  }

  function changeColor(color: OwnedAdventure['color']): void {
    actions.changeSettings(adventureId, { color })
  }

  function reorder(sourceId: string, targetId: string): void {
    const next = adventures.map(({ adventureId }) => adventureId)
    const source = next.indexOf(sourceId)
    const target = next.indexOf(targetId)
    if (source < 0 || target < 0 || source === target) {
      return
    }
    next.splice(source, 1)
    next.splice(target, 0, sourceId)
    actions.changeOrder(next)
  }

  async function unlink(): Promise<void> {
    if (!(await actions.unlink(adventureId))) {
      throw new Error('모험단 연동을 해제하지 못했습니다.')
    }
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
        <div className="grid gap-6 p-4 md:grid-cols-3 min-[900px]:p-3">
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
            <legend className="field-label mb-2">구분 색상</legend>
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
          <fieldset className="m-0 flex flex-wrap items-center gap-4 border-0 p-0">
            <legend className="field-label mb-2">새 캐릭터 기본값</legend>
            <label className="flex items-center gap-2">
              <Switch
                checked={adventure.defaultVisible}
                onCheckedChange={changeDefaultVisible}
                disabled={disabled}
              />{' '}
              공개
            </label>
            <label className="flex items-center gap-2">
              <Switch
                checked={adventure.defaultWeekly}
                onCheckedChange={changeDefaultWeekly}
                disabled={disabled}
              />{' '}
              숙제 포함
            </label>
          </fieldset>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 min-[900px]:p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">모험단 순서</span>
            {adventures.map((ordered, index) => (
              <AdventureOrderItem
                key={ordered.adventureId}
                adventure={ordered}
                previous={adventures[index - 1]?.adventureId}
                next={adventures[index + 1]?.adventureId}
                disabled={actions.pending}
                onReorder={reorder}
              />
            ))}
          </div>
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
          <h3>공개 및 숙제 설정</h3>
        </div>
        <GroupStatus group={group} />
        <TeamFlagSettings
          adventureId={adventureId}
          rows={rows}
          actions={actions}
          onDefaultSort={onDefaultSort}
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
          <TextFieldLabel>별칭</TextFieldLabel>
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
  previous,
  next,
  disabled,
  onReorder
}: {
  adventure: OwnedAdventure
  previous?: string
  next?: string
  disabled: boolean
  onReorder: (source: string, target: string) => void
}): React.JSX.Element {
  const { adventureId } = adventure
  const name = adventure.alias ?? adventure.adventureName
  const color = ADVENTURE_COLORS[adventure.color].style

  function drag(event: DragEvent<HTMLButtonElement>): void {
    event.dataTransfer.setData(ORDER_DATA, adventureId)
    event.dataTransfer.effectAllowed = 'move'
  }

  function dragOver(event: DragEvent<HTMLButtonElement>): void {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }

  function drop(event: DragEvent<HTMLButtonElement>): void {
    event.preventDefault()
    if (!disabled) {
      onReorder(event.dataTransfer.getData(ORDER_DATA), adventureId)
    }
  }

  function movePrevious(): void {
    if (previous !== undefined) {
      onReorder(adventureId, previous)
    }
  }

  function moveNext(): void {
    if (next !== undefined) {
      onReorder(adventureId, next)
    }
  }

  function moveByKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      if (event.key === 'ArrowLeft') {
        movePrevious()
      } else {
        moveNext()
      }
    }
  }

  return (
    <div className="inline-flex max-w-full items-center gap-1 rounded-control border border-line bg-surface">
      <button
        type="button"
        draggable={!disabled}
        disabled={disabled}
        aria-label={`${name} 순서 변경`}
        className="focus-ring-inset inline-flex min-h-8 min-w-0 cursor-grab items-center gap-1 px-2 text-xs font-semibold"
        onDragStart={drag}
        onDragOver={dragOver}
        onDrop={drop}
        onKeyDown={moveByKey}
      >
        <span aria-hidden="true" className="text-fg-muted">
          ⠿
        </span>
        <AdventureRosterLabel name={name} color={color} />
      </button>
      <IconButton
        size="sm"
        aria-label={`${name} 앞으로`}
        disabled={disabled || previous === undefined}
        onClick={movePrevious}
        icon={<ChevronUpIcon />}
      />
      <IconButton
        size="sm"
        aria-label={`${name} 뒤로`}
        disabled={disabled || next === undefined}
        onClick={moveNext}
        icon={<ChevronDownIcon />}
      />
    </div>
  )
}

function TeamFlagSettings({
  adventureId,
  rows,
  actions,
  onDefaultSort
}: {
  adventureId: string
  rows: readonly OwnedCharacter[]
  actions: OwnedAdventureActions
  onDefaultSort: () => void
}): React.JSX.Element | null {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [draft, setDraft] = useState<readonly string[] | null>(null)
  const orderedRows = arrangeCharacters(rows, draft)
  const savedKeys = rows.map(characterKey)
  const orderedKeys = orderedRows.map(characterKey)
  const orderChanged = orderedKeys.some((key, index) => key !== savedKeys[index])
  const selection = rows.filter((row) => selected.has(characterKey(row)))
  const all = selection.length === rows.length

  function moveCharacter(source: string, target: string): void {
    const from = orderedKeys.indexOf(source)
    const to = orderedKeys.indexOf(target)
    if (actions.pending || from < 0 || to < 0 || from === to) {
      return
    }
    const next = [...orderedKeys]
    next.splice(from, 1)
    next.splice(to, 0, source)
    setDraft(next)
  }

  async function saveOrder(): Promise<void> {
    const characters = orderedRows.map(({ serverId, characterId }) => ({ serverId, characterId }))
    if (orderChanged && (await actions.changeCharacterOrder(adventureId, characters))) {
      setDraft(null)
      onDefaultSort()
    }
  }

  function selectAll(checked: boolean): void {
    setSelected(new Set(checked ? rows.map(characterKey) : []))
  }

  function toggleSelected(character: OwnedCharacter, checked: boolean): void {
    setSelected((current) => {
      const next = new Set(current)
      const key = characterKey(character)
      if (checked) {
        next.add(key)
      } else {
        next.delete(key)
      }

      return next
    })
  }

  function update(patch: Partial<CharacterFlags>): void {
    const targets = selection.map(({ serverId, characterId }) => ({ serverId, characterId }))
    if (selection.length > 0) {
      actions.changeCharacters(adventureId, targets, patch)
    }
  }

  function show(): void {
    update({ visible: true })
  }
  function hide(): void {
    update({ visible: false })
  }
  function include(): void {
    update({ weekly: true })
  }
  function exclude(): void {
    update({ weekly: false })
  }

  function changeRow(
    { serverId, characterId }: OwnedCharacter,
    patch: Partial<CharacterFlags>
  ): void {
    actions.changeCharacters(adventureId, [{ serverId, characterId }], patch)
  }

  const locked = actions.pending || selection.length === 0
  const table = useDataTable<OwnedCharacter>({
    data: orderedRows,
    getRowId: characterKey,
    columns: [
      {
        id: 'selection',
        col: <col className="w-[44px] @max-[980px]/adventure:w-[40px]" />,
        header: (
          <th scope="col" className="text-center">
            <Checkbox
              aria-label="전체 선택"
              checked={all}
              indeterminate={!all && selection.length > 0}
              disabled={actions.pending}
              onCheckedChange={selectAll}
            />
          </th>
        ),
        cell: (row) => {
          function select(checked: boolean): void {
            toggleSelected(row, checked)
          }

          return (
            <td className="px-0 text-center">
              <Checkbox
                aria-label={`${row.characterName} 선택`}
                checked={selected.has(characterKey(row))}
                disabled={actions.pending}
                onCheckedChange={select}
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
        id: 'weekly',
        col: <col className="w-[96px] @max-[980px]/adventure:w-[56px]" />,
        header: (
          <th scope="col" className="px-1 text-center">
            숙제
          </th>
        ),
        cell: (row) => {
          function changeWeekly(weekly: boolean): void {
            changeRow(row, { weekly })
          }

          return (
            <td className="px-1 text-center">
              <Switch
                checked={row.weekly}
                aria-label={`${row.characterName} 숙제 ${row.weekly ? '제외' : '포함'}`}
                disabled={actions.pending}
                onCheckedChange={changeWeekly}
              />
            </td>
          )
        }
      },
      {
        id: 'visibility',
        col: <col className={ROSTER_VISIBILITY_COLUMN} />,
        header: (
          <th scope="col" className="px-0 text-center">
            공개
          </th>
        ),
        cell: (row) => {
          function toggleVisibility(): void {
            changeRow(row, { visible: !row.visible })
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
        col: <col className="w-[96px] @max-[980px]/adventure:w-16" />,
        header: (
          <th scope="col" className="px-0 text-center">
            순서
          </th>
        ),
        cell: (row, index) => (
          <CharacterOrderCell
            row={row}
            previous={orderedKeys[index - 1]}
            next={orderedKeys[index + 1]}
            disabled={actions.pending}
            onMove={moveCharacter}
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
          <Button size="sm" disabled={locked} onClick={include}>
            숙제 포함
          </Button>
          <Button size="sm" disabled={locked} onClick={exclude}>
            숙제 제외
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={actions.pending || !orderChanged}
            onClick={saveOrder}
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
                checked={selected.has(row.id)}
                disabled={actions.pending}
                onMove={moveCharacter}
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

function arrangeCharacters(
  rows: readonly OwnedCharacter[],
  draft: readonly string[] | null
): readonly OwnedCharacter[] {
  if (draft === null) {
    return rows
  }
  const remaining = new Map(rows.map((row) => [characterKey(row), row]))
  const ordered: OwnedCharacter[] = []
  for (const key of draft) {
    const row = remaining.get(key)
    if (row !== undefined) {
      ordered.push(row)
      remaining.delete(key)
    }
  }

  return [...ordered, ...remaining.values()]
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
  previous,
  next,
  disabled,
  onMove
}: {
  row: OwnedCharacter
  previous?: string
  next?: string
  disabled: boolean
  onMove: (source: string, target: string) => void
}): React.JSX.Element {
  const key = characterKey(row)

  function drag(event: DragEvent<HTMLButtonElement>): void {
    event.dataTransfer.setData(CHARACTER_ORDER_DATA, key)
    event.dataTransfer.effectAllowed = 'move'
  }

  function moveUp(): void {
    if (previous !== undefined) {
      onMove(key, previous)
    }
  }

  function moveDown(): void {
    if (next !== undefined) {
      onMove(key, next)
    }
  }

  function moveByKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveUp()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveDown()
    }
  }

  return (
    <td className="px-0 text-center">
      <div className="inline-flex items-center">
        <button
          type="button"
          draggable={!disabled}
          disabled={disabled}
          onDragStart={drag}
          onKeyDown={moveByKey}
          aria-label={`${row.characterName} 순서 변경`}
          className={`focus-ring-inset btn btn-ghost btn-sm w-8 cursor-grab px-0 ${ROSTER_WIDE_ONLY}`}
        >
          <span aria-hidden="true">⠿</span>
        </button>
        <IconButton
          size="sm"
          aria-label={`${row.characterName} 위로`}
          disabled={disabled || previous === undefined}
          onClick={moveUp}
          icon={<ChevronUpIcon />}
        />
        <IconButton
          size="sm"
          aria-label={`${row.characterName} 아래로`}
          disabled={disabled || next === undefined}
          onClick={moveDown}
          icon={<ChevronDownIcon />}
        />
      </div>
    </td>
  )
}
