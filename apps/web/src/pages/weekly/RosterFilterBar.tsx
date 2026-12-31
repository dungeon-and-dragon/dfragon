import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  Button,
  ChipGroup,
  CloseIcon,
  IconButton,
  SearchIcon,
  type TableSort,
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
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import type { AdventureRosterRow } from './AdventureRosterTable'
import {
  type FilterOption,
  EMPTY_ROSTER_FILTER,
  ROSTER_CLEAR_OPTIONS,
  ROSTER_SORT_OPTIONS,
  rosterSorting,
  type RosterFilterState,
  countActiveRosterFilters,
  hasActiveRosterFilters,
  parseRosterClearStatus,
  rosterRoleOptions
} from './roster-filter'

const ALL_OPTION: FilterOption = { value: '', label: '전체' }
const ALL_CHIP_OPTION: FilterOption = { value: 'any', label: '전체' }

function FilterSelectRow({
  label,
  options,
  value,
  includeAll = true,
  onChange
}: {
  label: string
  options: readonly FilterOption[]
  value: string
  includeAll?: boolean
  onChange: (value: string) => void
}): React.JSX.Element {
  const items = includeAll ? [ALL_OPTION, ...options] : [...options]
  const defaultValue = includeAll ? ALL_OPTION.value : (options[0]?.value ?? '')

  function handleChange(next: string | null): void {
    onChange(next ?? defaultValue)
  }

  return (
    <div className="flex items-center justify-between gap-3 text-sm text-fg">
      <span>{label}</span>
      <Select.Root items={items} value={value} onValueChange={handleChange}>
        <Select.Trigger size="sm" aria-label={label} data-filter-active={value !== defaultValue}>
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
  sorting,
  showSortInPopover,
  canReset = false,
  onSortingChange,
  onReset
}: {
  rows: readonly Pick<AdventureRosterRow, 'role'>[]
  filter: RosterFilterState
  onChange: (next: RosterFilterState) => void
  totalCount: number
  filteredCount: number
  columnSettings?: ReactNode
  sorting: readonly TableSort[]
  showSortInPopover?: boolean
  canReset?: boolean
  onSortingChange: (next: TableSort[]) => void
  onReset: () => void
}): React.JSX.Element {
  const mobile = useMediaQuery('(width < 768px)', {})
  const compactDesktop = useMediaQuery('(width < 1024px)', {})
  const [searchOpen, setSearchOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const sort =
    sorting.length === 1 && sorting[0]?.desc === true
      ? ROSTER_SORT_OPTIONS.find((item) => item.value === sorting[0]?.id)
      : undefined
  const sortValue = sorting.length === 0 ? 'default' : (sort?.value ?? '')
  const includePopoverSort = showSortInPopover ?? compactDesktop
  const hasSorting = sorting.length > 0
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

  function handleRoleChipChange(role: string): void {
    onChange({ ...filter, role: role === ALL_CHIP_OPTION.value ? '' : role })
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

  function closeSearch(): void {
    setSearchOpen(false)
    onChange({ ...filter, search: '' })
  }

  function toggleSearch(): void {
    if (searchOpen || filter.search !== '') {
      closeSearch()
    } else {
      setSearchOpen(true)
    }
  }

  function changeSort(value: string): void {
    const matched = ROSTER_SORT_OPTIONS.find((item) => item.value === value)
    if (matched) {
      onSortingChange(rosterSorting(matched.value))
    }
  }

  function clearSorting(): void {
    onSortingChange([])
  }

  function resetFilter(): void {
    clearMinFameDraft()
    onChange(EMPTY_ROSTER_FILTER)
    clearSorting()
  }

  function openSheet(): void {
    setSheetOpen(true)
  }

  function closeSheet(): void {
    setSheetOpen(false)
  }

  const search = (
    <TextField size="sm">
      <TextFieldInput
        type="search"
        placeholder="캐릭터 검색"
        aria-label="캐릭터 검색"
        value={filter.search}
        onChange={handleSearchChange}
      />
    </TextField>
  )
  const minFame = (
    <TextField size={mobile ? 'md' : 'sm'}>
      <TextFieldLabel>최소 명성</TextFieldLabel>
      <TextFieldNumericInput
        min={0}
        step={1}
        placeholder="0"
        value={minFameDraft ?? filter.minFame ?? ''}
        onValueChange={handleMinFameChange}
        onBlur={clearMinFameDraft}
      />
    </TextField>
  )
  const filterButton = (
    <Button size="sm" onClick={mobile ? openSheet : undefined}>
      <FilterIcon className="size-icon-sm" /> 필터
      {popoverCount > 0 && <span className="num">{formatNumber(popoverCount)}</span>}
    </Button>
  )
  const showSearch = searchOpen || filter.search !== ''

  return (
    <div className="flex flex-col gap-2 border-b border-line px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {!mobile && <div className="w-[220px] max-w-full">{search}</div>}
        <span className="num text-xs text-fg-subtle" aria-live="polite">
          {countLabel}
        </span>
        {mobile && sort && <span className="text-xs text-signal">{sort.label}</span>}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {mobile ? (
            <>
              <IconButton
                size="sm"
                aria-label="캐릭터 검색"
                aria-expanded={showSearch}
                pressed={showSearch}
                icon={<SearchIcon />}
                onClick={toggleSearch}
              />
              {filterButton}
              <BottomSheet
                title="필터"
                open={sheetOpen}
                onOpenChange={setSheetOpen}
                footer={
                  <div className="grid grid-cols-[auto_1fr] gap-2">
                    <Button onClick={resetFilter}>초기화</Button>
                    <Button variant="primary" onClick={closeSheet}>
                      {formatNumber(filteredCount)}명 보기
                    </Button>
                  </div>
                }
              >
                <div className="grid gap-4">
                  <div className="grid min-w-0 justify-items-start gap-2">
                    <span className="field-label">정렬</span>
                    <SegmentedChips>
                      <ChipGroup
                        aria-label="정렬 기준"
                        size="md"
                        items={ROSTER_SORT_OPTIONS}
                        value={sortValue}
                        onValueChange={changeSort}
                      />
                    </SegmentedChips>
                  </div>
                  <div className="grid min-w-0 justify-items-start gap-2">
                    <span className="field-label">역할</span>
                    <SegmentedChips>
                      <ChipGroup
                        aria-label="역할"
                        size="md"
                        items={[ALL_CHIP_OPTION, ...roleOptions]}
                        value={filter.role || ALL_CHIP_OPTION.value}
                        onValueChange={handleRoleChipChange}
                      />
                    </SegmentedChips>
                  </div>
                  <div className="grid justify-items-start gap-2">
                    <span className="field-label">클리어 여부</span>
                    <ChipGroup
                      aria-label="클리어 여부"
                      size="md"
                      items={[ALL_CHIP_OPTION, ...ROSTER_CLEAR_OPTIONS]}
                      value={filter.clearStatus || ALL_CHIP_OPTION.value}
                      onValueChange={handleClearStatusChange}
                    />
                  </div>
                  {minFame}
                </div>
              </BottomSheet>
            </>
          ) : (
            <Popover.Root>
              <Popover.Trigger render={filterButton} />
              <Popover.Popup>
                <div className="grid min-w-[240px] gap-2 p-3">
                  <Popover.Title>필터</Popover.Title>
                  {includePopoverSort && (
                    <FilterSelectRow
                      label="정렬"
                      options={ROSTER_SORT_OPTIONS}
                      value={sortValue}
                      includeAll={false}
                      onChange={changeSort}
                    />
                  )}
                  <FilterSelectRow
                    label="역할"
                    options={roleOptions}
                    value={filter.role}
                    onChange={handleRoleChange}
                  />
                  {minFame}
                  <FilterSelectRow
                    label="클리어 여부"
                    options={ROSTER_CLEAR_OPTIONS}
                    value={filter.clearStatus}
                    onChange={handleClearStatusChange}
                  />
                </div>
              </Popover.Popup>
            </Popover.Root>
          )}
          {columnSettings}
          {(hasSorting || hasFilters || canReset) &&
            (mobile ? (
              <IconButton
                size="sm"
                aria-label="필터와 열 설정 초기화"
                icon={<RefreshIcon />}
                onClick={handleReset}
              />
            ) : (
              <>
                {hasSorting && (
                  <Button size="sm" variant="ghost" onClick={clearSorting}>
                    정렬 해제
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={handleReset}>
                  <RefreshIcon className="size-icon-sm" /> 초기화
                </Button>
              </>
            ))}
        </div>
      </div>
      {mobile && showSearch && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{search}</div>
          <IconButton size="sm" aria-label="검색 닫기" icon={<CloseIcon />} onClick={closeSearch} />
        </div>
      )}
    </div>
  )
}
