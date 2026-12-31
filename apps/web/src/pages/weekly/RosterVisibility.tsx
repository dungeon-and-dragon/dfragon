import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Checkbox,
  ChipGroup,
  type DataTableResult,
  EyeIcon,
  EyeSlashIcon,
  type TableHeaderState,
  type TableRowState,
  TrashIcon
} from '@dfragon/ui'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { characterVisibilitySchema } from '#entities/account'
import type { CharacterVisibility, VisibilityChange } from './api/owned-management'
import { rosterRowKey, type VisibilityDraft } from './useVisibilityDraft'

const statuses = {
  public: { label: '공개', next: 'hidden', action: '숨기기', color: '' },
  hidden: { label: '숨김', next: 'removed', action: '제거하기', color: 'text-fg-subtle' },
  removed: { label: '제거', next: 'public', action: '공개하기', color: 'text-fg-danger' }
} as const

const NATIVE_ROSTER_CHECKBOX = (
  <button
    type="button"
    className="relative pointer-coarse:before:absolute pointer-coarse:before:-inset-2 disabled:cursor-not-allowed disabled:bg-control disabled:text-fg-disabled disabled:[--checkbox-line:var(--color-line)]"
  />
)

export function VisibilityActions({ draft }: { draft: VisibilityDraft }) {
  return (
    <div className="roster-visibility-actions flex shrink-0 items-center gap-2" data-dirty="">
      <span className="num mr-auto text-sm font-semibold">
        {formatNumber(draft.count)}명 변경됨
      </span>
      <Button size="sm" variant="ghost" disabled={draft.pending} onClick={draft.cancel}>
        취소
      </Button>
      <Button
        size="sm"
        variant="primary"
        disabled={draft.pending || draft.unavailable}
        onClick={draft.save}
      >
        저장
      </Button>
    </div>
  )
}

export function SelectRosterRows({
  state,
  disabled,
  nativeButton = false
}: {
  state: Pick<
    TableHeaderState,
    | 'filteredRowCount'
    | 'isAllFilteredRowsSelected'
    | 'isSomeFilteredRowsSelected'
    | 'toggleAllFilteredRowsSelected'
  >
  disabled: boolean
  nativeButton?: boolean
}) {
  return (
    <Checkbox
      aria-label="전체 선택"
      disabled={disabled || state.filteredRowCount === 0}
      checked={state.isAllFilteredRowsSelected}
      indeterminate={state.isSomeFilteredRowsSelected}
      onCheckedChange={state.toggleAllFilteredRowsSelected}
      nativeButton={nativeButton}
      render={nativeButton ? NATIVE_ROSTER_CHECKBOX : undefined}
    />
  )
}

type RowProps = {
  character: VisibilityChange & { characterName: string }
  row: Pick<TableRowState, 'selected' | 'toggleSelected'>
  draft: Pick<VisibilityDraft, 'current' | 'pending' | 'change'>
}

export function SelectRosterRow({
  character,
  row,
  disabled = false,
  nativeButton = false
}: Pick<RowProps, 'character' | 'row'> & { disabled?: boolean; nativeButton?: boolean }) {
  return (
    <span className="inline-flex shrink-0">
      <Checkbox
        aria-label={`${character.characterName} 선택`}
        checked={row.selected}
        disabled={disabled}
        onCheckedChange={row.toggleSelected}
        nativeButton={nativeButton}
        render={nativeButton ? NATIVE_ROSTER_CHECKBOX : undefined}
      />
    </span>
  )
}

export function BulkVisibility<T extends VisibilityChange>({
  rows,
  table,
  draft
}: {
  rows: readonly T[]
  table: Pick<DataTableResult<T>, 'rowSelection' | 'clearRowSelection'>
  draft: VisibilityDraft
}) {
  const selected = rows.filter((row) => table.rowSelection[rosterRowKey(row)])

  if (!selected.length) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-inset px-4 py-2 md:px-3">
      <span className="num mr-auto text-sm font-semibold">
        {formatNumber(selected.length)}명 선택
      </span>
      {characterVisibilitySchema.options.map((visibility) => {
        function apply(): void {
          draft.change(selected, visibility)
          table.clearRowSelection()
        }

        return (
          <Button
            key={visibility}
            size="sm"
            variant={visibility === 'removed' ? 'danger' : 'secondary'}
            disabled={draft.pending}
            onClick={apply}
          >
            {statuses[visibility].label}
          </Button>
        )
      })}
      <Button size="sm" variant="ghost" disabled={draft.pending} onClick={table.clearRowSelection}>
        선택 해제
      </Button>
    </div>
  )
}

export function RosterVisibility({ character, row, draft }: RowProps) {
  const visibility = draft.current(character)
  const status = statuses[visibility]
  const dirty = visibility !== character.visibility

  function cycle(): void {
    draft.change([character], status.next)

    if (row.selected) {
      row.toggleSelected(false)
    }
  }

  return (
    <td className="px-0 text-center" data-dirty={dirty || undefined}>
      <Button
        size="sm"
        variant={dirty ? 'secondary' : 'ghost'}
        aria-label={`${character.characterName} ${status.action}`}
        disabled={draft.pending}
        onClick={cycle}
      >
        <span className={`inline-flex items-center gap-1 ${status.color}`}>
          <StatusIcon visibility={visibility} />
          <span>{status.label}</span>
        </span>
      </Button>
    </td>
  )
}

const VISIBILITY_ITEMS = characterVisibilitySchema.options.map((value) => ({
  value,
  label: statuses[value].label
}))

export function VisibilityChips({
  character,
  visibility,
  onChange,
  onSelect
}: {
  character: RowProps['character']
  visibility: CharacterVisibility
  onChange: VisibilityDraft['change']
  onSelect: (selected: boolean) => void
}) {
  function change(next: CharacterVisibility): void {
    onChange([character], next)
    onSelect(false)
  }

  return (
    <SegmentedChips>
      <ChipGroup
        aria-label={`${character.characterName} 공개 상태`}
        items={VISIBILITY_ITEMS}
        value={visibility}
        onValueChange={change}
      />
    </SegmentedChips>
  )
}

function StatusIcon({ visibility }: { visibility: CharacterVisibility }) {
  if (visibility === 'removed') {
    return <TrashIcon className="size-icon-sm" />
  }

  const Icon = visibility === 'public' ? EyeIcon : EyeSlashIcon

  return <Icon className="size-icon-sm" />
}
