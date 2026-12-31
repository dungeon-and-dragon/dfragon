import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Checkbox,
  ChipGroup,
  type DataTableResult,
  type TableHeaderState,
  type TableRowState
} from '@dfragon/ui'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { characterVisibilitySchema } from '#entities/account'
import type { CharacterVisibility, VisibilityChange } from './api/owned-management'
import { rosterRowKey, type VisibilityDraft } from './useVisibilityDraft'

const VISIBILITY_LABELS: Record<CharacterVisibility, string> = {
  public: '공개',
  hidden: '숨김',
  removed: '제거'
}

const NATIVE_ROSTER_CHECKBOX = (
  <button
    type="button"
    className="relative pointer-coarse:before:absolute pointer-coarse:before:-inset-2 disabled:cursor-not-allowed disabled:bg-control disabled:text-fg-disabled disabled:[--checkbox-line:var(--color-line)]"
  />
)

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

export function SelectRosterRow({
  character,
  row,
  disabled = false,
  nativeButton = false
}: {
  character: { characterName: string }
  row: Pick<TableRowState, 'selected' | 'toggleSelected'>
  disabled?: boolean
  nativeButton?: boolean
}) {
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
            {VISIBILITY_LABELS[visibility]}
          </Button>
        )
      })}
      <Button size="sm" variant="ghost" disabled={draft.pending} onClick={table.clearRowSelection}>
        선택 해제
      </Button>
    </div>
  )
}

const VISIBILITY_ITEMS = characterVisibilitySchema.options.map((value) => ({
  value,
  label: VISIBILITY_LABELS[value]
}))

export function VisibilityChips({
  character,
  visibility,
  onChange,
  onSelect
}: {
  character: VisibilityChange & { characterName: string }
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
