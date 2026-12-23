import {
  Button,
  Checkbox,
  ChevronLeftIcon,
  ChevronRightIcon,
  FilterIcon,
  IconButton,
  Pagination,
  Popover,
  Select,
  TextField,
  TextFieldInput,
  TextFieldLabel
} from '@dfragon/ui'
import type { Table } from '@tanstack/react-table'
import type { ChangeEvent } from 'react'
import { CLEAR_NAMES, INITIAL_CHARACTERS, ROLE_NAMES, type BoardCharacter } from './characters'

type Option = Readonly<{ value: string; label: string }>

const JOB_OPTIONS = [...new Set(INITIAL_CHARACTERS.map(({ jobName }) => jobName))].flatMap((job) =>
  job !== null ? [{ value: job, label: job }] : []
)

const ROLE_OPTIONS = [...new Set(INITIAL_CHARACTERS.map(({ role }) => role))].flatMap((role) =>
  role !== null ? [{ value: role, label: ROLE_NAMES[role] }] : []
)
const PAGE_SIZES = [2, 8, 16, 24].map((size) => ({ value: String(size), label: `${size}개씩` }))
const GROUP_PAGE_SIZES = [1, 2, 3].map((size) => ({ value: String(size), label: `${size}개씩` }))

const CLEAR_OPTIONS = [
  { value: 'all', label: '모두 완료' },
  { value: 'pending', label: '미완료 있음' },
  { value: 'none', label: '완료 없음' }
]

function Choice({
  name,
  options,
  value,
  onChange
}: {
  name: string
  options: readonly Option[]
  value: string
  onChange: (value: string) => void
}) {
  function selectValue(next: string | null) {
    if (next !== null) {
      onChange(next)
    }
  }

  const selected = options.find((option) => option.value === value)

  return (
    <Select.Root value={value} onValueChange={selectValue}>
      <Select.Trigger size="sm" aria-label={name}>
        <Select.Value>{selected?.label}</Select.Value>
      </Select.Trigger>
      <Select.Popup aria-label={name}>
        {options.map((option) => (
          <Select.Item key={option.value} value={option.value}>
            <Select.ItemText>{option.label}</Select.ItemText>
          </Select.Item>
        ))}
      </Select.Popup>
    </Select.Root>
  )
}

function filterChoice(
  table: Table<BoardCharacter>,
  id: string,
  name: string,
  options: readonly Option[]
) {
  const column = table.getColumn(id)
  const selected = column?.getFilterValue()

  function setFilter(value: string) {
    column?.setFilterValue(value || undefined)
    table.setPageIndex(0)
  }

  return (
    <Choice
      name={name}
      options={[{ value: '', label: '전체' }, ...options]}
      value={typeof selected === 'string' ? selected : ''}
      onChange={setFilter}
    />
  )
}

export function ColumnFilters({ table }: { table: Table<BoardCharacter> }) {
  const count = table.getState().columnFilters.length
  const fame = table.getColumn('fame')
  const minimum = fame?.getFilterValue()

  function changeMinimum(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.valueAsNumber
    fame?.setFilterValue(Number.isFinite(next) && next > 0 ? next : undefined)
    table.setPageIndex(0)
  }

  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Button size="sm">
            <FilterIcon /> 필터 {count > 0 && count}
          </Button>
        }
      />
      <Popover.Popup>
        <div className="tanstack-filters">
          <Popover.Title>필터</Popover.Title>
          <div className="tanstack-filter-row">
            <span>직업</span>
            {filterChoice(table, 'job', '직업', JOB_OPTIONS)}
          </div>
          <div className="tanstack-filter-row">
            <span>역할</span>
            {filterChoice(table, 'role', '역할', ROLE_OPTIONS)}
          </div>
          <TextField size="sm">
            <TextFieldLabel>최소 명성</TextFieldLabel>
            <TextFieldInput
              type="number"
              min={0}
              value={typeof minimum === 'number' ? String(minimum) : ''}
              onChange={changeMinimum}
            />
          </TextField>
          <div className="tanstack-filter-row">
            <span>클리어 여부</span>
            {filterChoice(table, 'clears', '클리어 여부', CLEAR_OPTIONS)}
          </div>
        </div>
      </Popover.Popup>
    </Popover.Root>
  )
}

export function ColumnSettings({
  table,
  labels,
  moveColumn
}: {
  table: Table<BoardCharacter>
  labels: Readonly<Record<string, string>>
  moveColumn: (from: string, to: string) => void
}) {
  const columns = table.getCenterLeafColumns().filter((column) => labels[column.id] !== undefined)

  return (
    <Popover.Root>
      <Popover.Trigger render={<Button size="sm">열 설정</Button>} />
      <Popover.Popup>
        <div className="tanstack-columns">
          <Popover.Title>열 설정</Popover.Title>
          {table
            .getLeftLeafColumns()
            .filter((column) => column.id === 'character')
            .map((column) => (
              <div className="tanstack-column-row" key={column.id}>
                <span className="font-semibold">캐릭터</span>
                <span className="text-fg-subtle">고정</span>
              </div>
            ))}
          {columns.map((column, index) => {
            const label = labels[column.id]
            const previous = columns[index - 1]
            const next = columns[index + 1]

            function updateVisibility(checked: boolean) {
              column.toggleVisibility(checked)
            }

            function moveLeft() {
              if (previous !== undefined) {
                moveColumn(column.id, previous.id)
              }
            }

            function moveRight() {
              if (next !== undefined) {
                moveColumn(column.id, next.id)
              }
            }

            return (
              <div className="tanstack-column-row" key={column.id}>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={column.getIsVisible()}
                    disabled={!column.getCanHide()}
                    onCheckedChange={updateVisibility}
                  />
                  {label}
                </label>
                <div className="flex">
                  <IconButton
                    aria-label={`${label} 열 왼쪽으로 이동`}
                    size="sm"
                    icon={<ChevronLeftIcon />}
                    disabled={previous === undefined}
                    onClick={moveLeft}
                  />
                  <IconButton
                    aria-label={`${label} 열 오른쪽으로 이동`}
                    size="sm"
                    icon={<ChevronRightIcon />}
                    disabled={next === undefined}
                    onClick={moveRight}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </Popover.Popup>
    </Popover.Root>
  )
}

export function TablePagination({ table }: { table: Table<BoardCharacter> }) {
  const { pageIndex, pageSize } = table.getState().pagination
  const grouped = table.getState().grouping.length > 0

  function changePage(page: number) {
    table.setPageIndex(page - 1)
  }

  function changePageSize(value: string) {
    table.setPageSize(Number(value))
    table.setPageIndex(0)
  }

  return (
    <div className="tanstack-footer">
      <Pagination
        page={pageIndex + 1}
        pageCount={Math.max(1, table.getPageCount())}
        onPageChange={changePage}
      />
      <Choice
        name={grouped ? '페이지당 모험단 수' : '페이지당 행 수'}
        options={grouped ? GROUP_PAGE_SIZES : PAGE_SIZES}
        value={String(pageSize)}
        onChange={changePageSize}
      />
    </div>
  )
}

export function matchesClearStatus(count: number, status: string) {
  if (status === 'all') {
    return count === CLEAR_NAMES.length
  }

  if (status === 'none') {
    return count === 0
  }

  return count < CLEAR_NAMES.length
}
