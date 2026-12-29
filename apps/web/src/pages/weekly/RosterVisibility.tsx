import { formatNumber } from '@dfragon/lib/number-format'
import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import {
  Button,
  Checkbox,
  type DataTableResult,
  type TableHeaderState,
  type TableRowState
} from '@dfragon/ui'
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
    className="disabled:cursor-not-allowed disabled:bg-control disabled:text-fg-disabled disabled:[--checkbox-line:var(--color-line)]"
  />
)

export function VisibilityActions({ draft }: { draft: VisibilityDraft }) {
  const changed = draft.count > 0
  const mobile = useMediaQuery('(width < 768px)', {})
  const saveSize = mobile ? 'lg' : 'sm'

  return (
    <div
      className="roster-visibility-actions flex shrink-0 items-center gap-2"
      data-dirty={changed || undefined}
    >
      {changed && (
        <>
          <span className="num text-sm font-semibold">{formatNumber(draft.count)}명 변경됨</span>
          <Button size="sm" variant="ghost" disabled={draft.pending} onClick={draft.cancel}>
            취소
          </Button>
        </>
      )}
      <Button
        size={saveSize}
        variant="primary"
        disabled={!changed || draft.pending || draft.unavailable}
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
  draft,
  nativeButton = false
}: RowProps & { nativeButton?: boolean }) {
  return (
    <span className="inline-flex shrink-0" data-visibility={draft.current(character)}>
      <Checkbox
        aria-label={`${character.characterName} 선택`}
        checked={row.selected}
        disabled={draft.pending}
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

export function RosterVisibility({
  character,
  row,
  draft,
  compact = false
}: RowProps & { compact?: boolean }) {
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
    <td
      className={`px-0 text-center ${compact ? 'max-sm:*:w-8 max-sm:*:px-0' : ''}`}
      data-dirty={dirty || undefined}
    >
      <Button
        size="sm"
        variant={dirty ? 'secondary' : 'ghost'}
        aria-label={`${character.characterName} ${status.action}`}
        disabled={draft.pending}
        onClick={cycle}
      >
        <span className={`inline-flex items-center gap-1 ${status.color}`}>
          <StatusIcon visibility={visibility} />
          <span className={compact ? 'max-sm:sr-only' : undefined}>{status.label}</span>
        </span>
      </Button>
    </td>
  )
}

function StatusIcon({ visibility }: { visibility: CharacterVisibility }) {
  if (visibility === 'removed') {
    return (
      <svg
        aria-hidden="true"
        className="size-icon-sm"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 7h16" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
        <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
        <path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
      </svg>
    )
  }

  return (
    <svg
      aria-hidden="true"
      className="size-icon-sm"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.2 10.65C6.45 8.25 9 7.25 12 7.25s5.55 1 7.8 3.4a1.95 1.95 0 0 1 0 2.7c-2.25 2.4-4.8 3.4-7.8 3.4s-5.55-1-7.8-3.4a1.95 1.95 0 0 1 0-2.7Z" />
      {visibility === 'public' ? (
        <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" opacity="0.7" />
      ) : (
        <path d="m5 5 14 14" />
      )}
    </svg>
  )
}
