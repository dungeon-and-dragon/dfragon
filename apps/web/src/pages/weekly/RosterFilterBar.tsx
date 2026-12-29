import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  FilterIcon,
  Popover,
  RefreshIcon,
  Select,
  TextField,
  TextFieldInput,
  TextFieldNumericInput,
  TextFieldLabel
} from '@dfragon/ui'
import { type ChangeEvent, type ReactNode, useState } from 'react'
import type { AdventureRosterRow } from './AdventureRosterTable'
import {
  type FilterOption,
  ROSTER_CLEAR_OPTIONS,
  type RosterFilterState,
  countActiveRosterFilters,
  hasActiveRosterFilters,
  parseRosterClearStatus,
  rosterRoleOptions
} from './roster-filter'

const ALL_OPTION: FilterOption = { value: '', label: '전체' }

function FilterSelectRow({
  label,
  options,
  value,
  onChange
}: {
  label: string
  options: readonly FilterOption[]
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const items = [ALL_OPTION, ...options]

  function handleChange(next: string | null): void {
    onChange(next ?? '')
  }

  return (
    <div className="flex items-center justify-between gap-3 text-sm text-fg">
      <span>{label}</span>
      <Select.Root items={items} value={value} onValueChange={handleChange}>
        <Select.Trigger
          size="sm"
          aria-label={label}
          data-filter-active={value !== ALL_OPTION.value}
        >
          <Select.Value />
        </Select.Trigger>
        <Select.Popup aria-label={label}>
          {items.map((item) => (
            <Select.Item key={item.value} value={item.value}>
              <Select.ItemText>{item.label}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </div>
  )
}

export function RosterFilterBar({
  rows,
  filter,
  onChange,
  totalCount,
  filteredCount,
  columnSettings,
  hasSorting,
  canReset = false,
  onClearSorting,
  onReset
}: {
  rows: readonly Pick<AdventureRosterRow, 'role'>[]
  filter: RosterFilterState
  onChange: (next: RosterFilterState) => void
  totalCount: number
  filteredCount: number
  columnSettings?: ReactNode
  hasSorting: boolean
  canReset?: boolean
  onClearSorting?: () => void
  onReset: () => void
}): React.JSX.Element {
  const [minFameDraft, setMinFameDraft] = useState<string | null>(null)
  const roleOptions = rosterRoleOptions(rows, filter.role)
  const popoverCount = countActiveRosterFilters(filter)
  const hasFilters = hasActiveRosterFilters(filter)
  const countLabel = hasFilters
    ? `${formatNumber(filteredCount)} / ${formatNumber(totalCount)}명`
    : `${formatNumber(totalCount)}명`

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>): void {
    onChange({ ...filter, search: event.currentTarget.value })
  }

  function handleRoleChange(role: string): void {
    onChange({ ...filter, role })
  }

  function handleMinFameChange(raw: string, valid: boolean): void {
    const minFame = valid && raw !== '' ? Number(raw) : null
    setMinFameDraft(raw)
    onChange({ ...filter, minFame })
  }

  function clearMinFameDraft(): void {
    setMinFameDraft(null)
  }

  function handleReset(): void {
    clearMinFameDraft()
    onReset()
  }

  function handleClearStatusChange(value: string): void {
    onChange({ ...filter, clearStatus: parseRosterClearStatus(value) })
  }

  return (
    <div className="@container/roster flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 md:px-3">
      <div className="w-[220px] max-w-full max-sm:w-full">
        <TextField size="sm">
          <TextFieldInput
            type="search"
            placeholder="캐릭터 검색"
            aria-label="캐릭터 검색"
            value={filter.search}
            onChange={handleSearchChange}
          />
        </TextField>
      </div>
      <span className="num text-xs text-fg-subtle" aria-live="polite">
        {countLabel}
      </span>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <div className="flex shrink-0 items-center gap-2 @max-[480px]/roster:[&_.btn]:h-(--height-control-md) @max-[480px]/roster:[&_.btn]:px-4">
          <Popover.Root>
            <Popover.Trigger
              render={
                <Button size="sm">
                  <FilterIcon className="size-icon-sm" /> 필터
                  {popoverCount > 0 && <span className="num">{formatNumber(popoverCount)}</span>}
                </Button>
              }
            />
            <Popover.Popup>
              <div className="grid min-w-[240px] gap-2 p-3">
                <Popover.Title>필터</Popover.Title>
                <FilterSelectRow
                  label="역할"
                  options={roleOptions}
                  value={filter.role}
                  onChange={handleRoleChange}
                />
                <TextField size="sm">
                  <TextFieldLabel>최소 명성</TextFieldLabel>
                  <TextFieldNumericInput
                    min={0}
                    step={1}
                    value={minFameDraft ?? filter.minFame ?? ''}
                    onValueChange={handleMinFameChange}
                    onBlur={clearMinFameDraft}
                  />
                </TextField>
                <FilterSelectRow
                  label="클리어 여부"
                  options={ROSTER_CLEAR_OPTIONS}
                  value={filter.clearStatus}
                  onChange={handleClearStatusChange}
                />
              </div>
            </Popover.Popup>
          </Popover.Root>
          {columnSettings}
        </div>
        {(hasSorting || hasFilters || canReset) && (
          <div className="flex flex-wrap items-center gap-2">
            {hasSorting && onClearSorting !== undefined && (
              <Button size="sm" variant="ghost" onClick={onClearSorting}>
                정렬 해제
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={handleReset}>
              <RefreshIcon className="size-icon-sm" /> 초기화
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
