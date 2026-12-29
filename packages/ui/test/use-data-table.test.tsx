import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  DataTable,
  useDataTable,
  type DataTableResult,
  type TableColumnFilter,
  type TableColumnPinning,
  type TableExpanded,
  type TableRowSelection,
  type TableSort
} from '../src/index'

const SCORES = [
  { id: 'high-a', score: 10 },
  { id: 'high-b', score: 10 },
  { id: 'low', score: 5 }
]

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function render(children: ReactNode) {
  await act(async () => root.render(children))
}

function Counter() {
  const [count, setCount] = useState(0)
  function increment() {
    setCount(count + 1)
  }

  return <button onClick={increment}>{count}</button>
}

function ScoreTable({
  showScore,
  sort,
  rowIdPrefix = '',
  label = '이름',
  fixed,
  wrap,
  tableLabel
}: {
  showScore: boolean
  sort?: { id: string; desc: boolean }
  rowIdPrefix?: string
  label?: string
  fixed?: boolean
  wrap?: boolean
  tableLabel?: string
}) {
  const table = useDataTable({
    data: SCORES,
    getRowId: (row) => rowIdPrefix + row.id,
    sort,
    columns: [
      showScore && {
        id: 'score',
        col: <col className="score-column" />,
        header: <th scope="col">점수</th>,
        cell: (row) => <td>{row.score}</td>,
        compare: (a, b) => a.score - b.score
      },
      {
        id: 'name',
        header: <th scope="col">{label}</th>,
        cell: (row, index) => (
          <th scope="row">
            {index + 1}. {row.id} <Counter />
          </th>
        )
      }
    ]
  })

  return <DataTable table={table} fixed={fixed} wrap={wrap} aria-label={tableLabel} />
}

function displayedRows() {
  const cells = [...container.querySelectorAll('tbody th')]

  return cells.map((cell) => cell.textContent)
}

it('표시 옵션을 기존 표 클래스와 접근 가능한 이름에 반영한다', async () => {
  await render(<ScoreTable showScore={false} />)
  const table = container.querySelector('table')
  expect(table?.className).toBe('table')
  expect(table?.getAttribute('aria-label')).toBeNull()

  await render(<ScoreTable showScore={false} wrap tableLabel="캐릭터 점수" />)
  expect(table?.className).toBe('table table-wrap')
  expect(table?.getAttribute('aria-label')).toBe('캐릭터 점수')

  await render(<ScoreTable showScore={false} fixed wrap />)
  expect(table?.className).toBe('table table-fixed table-wrap')
})

it('오름차순과 내림차순에서 동점인 행의 순서를 유지하고 표시 순번을 다시 매긴다', async () => {
  await render(<ScoreTable showScore sort={{ id: 'score', desc: false }} />)
  expect(displayedRows()).toEqual(['1. low 0', '2. high-a 0', '3. high-b 0'])

  await render(<ScoreTable showScore sort={{ id: 'score', desc: true }} />)
  expect(displayedRows()).toEqual(['1. high-a 0', '2. high-b 0', '3. low 0'])
})

it('열을 추가하거나 제거할 때 남은 셀의 상태와 focus를 유지한다', async () => {
  const sort = { id: 'score', desc: true }
  await render(<ScoreTable showScore={false} sort={sort} />)
  expect(container.querySelector('colgroup')).toBeNull()
  expect(container.querySelector('thead tr')?.textContent).toBe('이름')
  const counter = container.querySelector('button')

  if (counter == null) {
    throw new Error('테스트 준비: 카운터 버튼이 없습니다.')
  }

  counter.focus()
  await act(async () => counter.click())

  await render(<ScoreTable showScore sort={sort} label="캐릭터" />)
  const colClasses = [...container.querySelectorAll('colgroup col')].map((col) => col.className)
  expect(colClasses).toEqual(['score-column', ''])
  expect(container.querySelector('thead tr')?.textContent).toBe('점수캐릭터')
  expect(container.querySelector('tbody td')?.textContent).toBe('10')
  expect(container.querySelector('tbody th')?.textContent).toBe('1. high-a 1')
  expect(container.querySelector('button')).toBe(counter)
  expect(document.activeElement).toBe(counter)

  await render(<ScoreTable showScore={false} sort={sort} label="캐릭터" />)
  expect(container.querySelector('colgroup')).toBeNull()
  expect(container.querySelector('thead tr')?.textContent).toBe('캐릭터')
  expect(container.querySelector('tbody tr')?.textContent).toBe('1. high-a 1')
  expect(document.activeElement).toBe(counter)
})

it('데이터가 같아도 getRowId가 읽는 값이 바뀌면 행 ID를 갱신한다', async () => {
  await render(<ScoreTable showScore={false} />)
  const row = container.querySelector('tbody tr')
  expect(row?.textContent).toBe('1. high-a 0')

  await render(<ScoreTable showScore={false} rowIdPrefix="new-" />)
  expect(row?.isConnected).toBe(false)
  expect(container.querySelector('tbody tr')?.textContent).toBe('1. high-a 0')
})

const MISSING_SCORES = [
  { id: '결측 1', score: undefined },
  { id: '큰 값', score: 20 },
  { id: '결측 2', score: null },
  { id: '작은 값', score: 0 },
  { id: '결측 3', score: undefined }
]

type MissingScoreRow = (typeof MISSING_SCORES)[number]

function missingScoreRowId(row: MissingScoreRow) {
  return row.id
}

function MissingScoreTable({
  descending,
  negate = false
}: {
  descending: boolean
  negate?: boolean
}) {
  const table = useDataTable({
    data: MISSING_SCORES,
    getRowId: missingScoreRowId,
    sort: { id: 'score', desc: descending },
    columns: [
      {
        id: 'score',
        header: <th scope="col">점수</th>,
        cell: (row) => <th scope="row">{row.id}</th>,
        sortValue: (row) => {
          const multiplier = negate ? -1 : 1

          if (row.score != null) {
            return multiplier * row.score
          }

          return row.score
        }
      }
    ]
  })

  return <DataTable table={table} />
}

it('숫자 정렬의 양방향에서 결측값을 입력 순서대로 마지막에 둔다', async () => {
  await render(<MissingScoreTable descending={false} />)
  expect(displayedRows()).toEqual(['작은 값', '큰 값', '결측 1', '결측 2', '결측 3'])

  await render(<MissingScoreTable descending />)
  expect(displayedRows()).toEqual(['큰 값', '작은 값', '결측 1', '결측 2', '결측 3'])
})

it('데이터와 행 ID가 같아도 sortValue가 바뀌면 변경된 값으로 정렬한다', async () => {
  await render(<MissingScoreTable descending={false} />)
  expect(displayedRows()).toEqual(['작은 값', '큰 값', '결측 1', '결측 2', '결측 3'])

  await render(<MissingScoreTable descending={false} negate />)
  expect(displayedRows()).toEqual(['큰 값', '작은 값', '결측 1', '결측 2', '결측 3'])
})

type CharacterRow = {
  id: string
  name: string
  fame: number | null | undefined
  score: number | null | undefined
  role: string
  clears: number
}

const MULTI_SORT_ROWS: CharacterRow[] = [
  { id: 'c1', name: '캐릭터1', fame: 60000, score: 120, role: '딜러', clears: 2 },
  { id: 'c2', name: '캐릭터2', fame: 60000, score: 0, role: '버퍼', clears: 1 },
  { id: 'c3', name: '캐릭터3', fame: 60000, score: 120, role: '딜러', clears: 3 },
  { id: 'c4', name: '캐릭터4', fame: null, score: 90, role: '딜러', clears: 0 },
  { id: 'c5', name: '캐릭터5', fame: 0, score: 50, role: '시너지', clears: 1 },
  { id: 'c6', name: '캐릭터6', fame: undefined, score: 90, role: '버퍼', clears: 2 },
  { id: 'c7', name: '캐릭터7', fame: Number.NaN, score: 200, role: '딜러', clears: 2 }
]

let latestTable: DataTableResult<CharacterRow> | null = null

function CharacterTableHarness({
  rows = MULTI_SORT_ROWS,
  defaultSorting,
  sorting,
  onSortingChange,
  defaultColumnPinning,
  columnPinning,
  onColumnPinningChange,
  defaultColumnVisibility,
  columnVisibility,
  onColumnVisibilityChange,
  negateScore = false,
  withFocusButton = false
}: {
  rows?: readonly CharacterRow[]
  defaultSorting?: readonly TableSort[]
  sorting?: readonly TableSort[]
  onSortingChange?: (next: TableSort[]) => void
  defaultColumnPinning?: TableColumnPinning
  columnPinning?: TableColumnPinning
  onColumnPinningChange?: (next: TableColumnPinning) => void
  defaultColumnVisibility?: Readonly<Record<string, boolean>>
  columnVisibility?: Readonly<Record<string, boolean>>
  onColumnVisibilityChange?: (next: Record<string, boolean>) => void
  negateScore?: boolean
  withFocusButton?: boolean
}) {
  const table = useDataTable<CharacterRow>({
    data: rows,
    getRowId: (row) => row.id,
    defaultSorting,
    sorting,
    onSortingChange,
    multiSort: true,
    defaultColumnPinning,
    columnPinning,
    onColumnPinningChange,
    defaultColumnVisibility,
    columnVisibility,
    onColumnVisibilityChange,
    columns: [
      {
        id: 'name',
        size: 160,
        enableHiding: false,
        header: (col) => (
          <th scope="col" data-col={col.id} data-pinned={col.pinned || undefined}>
            캐릭터
          </th>
        ),
        cell: (row) => (
          <th scope="row">
            {row.name}
            {withFocusButton ? <Counter /> : null}
          </th>
        )
      },
      {
        id: 'fame',
        size: 100,
        sortValue: (row) => row.fame,
        header: <th scope="col">명성</th>,
        cell: (row) => <td>{row.fame == null || Number.isNaN(row.fame) ? '—' : row.fame}</td>
      },
      {
        id: 'score',
        size: 110,
        sortValue: (row) => {
          if (row.score == null) {
            return row.score
          }

          if (negateScore) {
            return -row.score
          }

          return row.score
        },
        header: <th scope="col">점수</th>,
        cell: (row) => <td>{row.score ?? '—'}</td>
      },
      {
        id: 'role',
        size: 80,
        enablePinning: false,
        header: <th scope="col">역할</th>,
        cell: (row) => <td>{row.role}</td>
      },
      {
        id: 'clears',
        size: 90,
        header: <th scope="col">클리어</th>,
        cell: (row) => <td>{row.clears}</td>
      }
    ]
  })

  latestTable = table

  return <DataTable table={table} fixed aria-label="캐릭터 목록" />
}

function rowIds() {
  if (latestTable === null) {
    return []
  }

  return latestTable.rows.map((row) => row.id)
}

function headerLabels() {
  return [...container.querySelectorAll('thead th')].map((cell) => cell.textContent)
}

function colWidths() {
  return [...container.querySelectorAll('colgroup col')].map(
    (col) => (col as HTMLElement).style.width
  )
}

it('명성 동점은 점수로 비교하고 모든 기준이 같으면 입력 순서를 유지하며 0과 결측값을 구분한다', async () => {
  await render(
    <CharacterTableHarness
      defaultSorting={[
        { id: 'fame', desc: true },
        { id: 'score', desc: true }
      ]}
    />
  )
  expect(rowIds()).toEqual(['c1', 'c3', 'c2', 'c5', 'c7', 'c4', 'c6'])

  await render(
    <CharacterTableHarness
      sorting={[
        { id: 'fame', desc: true },
        { id: 'score', desc: false }
      ]}
    />
  )
  expect(rowIds()).toEqual(['c2', 'c1', 'c3', 'c5', 'c4', 'c6', 'c7'])

  await render(
    <CharacterTableHarness
      sorting={[
        { id: 'fame', desc: false },
        { id: 'score', desc: true }
      ]}
    />
  )
  expect(rowIds()).toEqual(['c5', 'c1', 'c3', 'c2', 'c7', 'c4', 'c6'])
})

it('다중 정렬을 토글하고 해제하면 우선순위를 갱신하고 입력 순서로 돌아온다', async () => {
  await render(<CharacterTableHarness />)
  expect(rowIds()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'])

  await act(async () => latestTable?.toggleSort('fame'))
  expect(latestTable?.getColumn('fame')?.sortIndex).toBe(0)
  expect(latestTable?.getColumn('fame')?.sortDirection).toBe('desc')

  await act(async () => latestTable?.toggleSort('score'))
  expect(latestTable?.getColumn('fame')?.sortIndex).toBe(0)
  expect(latestTable?.getColumn('score')?.sortIndex).toBe(1)
  expect(latestTable?.getColumn('score')?.sortDirection).toBe('desc')
  expect(rowIds()).toEqual(['c1', 'c3', 'c2', 'c5', 'c7', 'c4', 'c6'])

  await act(async () => latestTable?.clearSorting())
  expect(latestTable?.sorting).toEqual([])
  expect(rowIds()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'])

  await act(async () => latestTable?.toggleSort('fame', false))
  expect(latestTable?.sorting).toEqual([{ id: 'fame', desc: true }])
  await act(async () => latestTable?.toggleSort('fame', false))
  expect(latestTable?.sorting).toEqual([{ id: 'fame', desc: false }])
  await act(async () => latestTable?.toggleSort('fame', false))
  expect(latestTable?.sorting).toEqual([])
  expect(rowIds()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'])
})

it('데이터 참조가 같아도 2차 정렬 열의 sortValue가 바뀌면 재정렬한다', async () => {
  const sorting = [
    { id: 'fame', desc: true },
    { id: 'score', desc: true }
  ]
  await render(<CharacterTableHarness sorting={sorting} negateScore={false} />)
  expect(rowIds()).toEqual(['c1', 'c3', 'c2', 'c5', 'c7', 'c4', 'c6'])

  await render(<CharacterTableHarness sorting={sorting} negateScore />)
  expect(rowIds()).toEqual(['c2', 'c1', 'c3', 'c5', 'c4', 'c6', 'c7'])
})

it('열을 고정하거나 해제하면 헤더, colgroup, 셀 순서와 고정 경계를 맞춘다', async () => {
  await render(
    <CharacterTableHarness defaultColumnPinning={{ left: ['name', 'fame'], right: ['clears'] }} />
  )
  const tableEl = container.querySelector('table')
  expect(tableEl?.getAttribute('data-pinned')).toBe('true')
  expect(tableEl?.style.minWidth).toBe('540px')
  expect(headerLabels()).toEqual(['캐릭터', '명성', '점수', '역할', '클리어'])
  expect(colWidths()).toEqual(['160px', '100px', '110px', '80px', '90px'])
  expect(latestTable?.getColumn('name')?.pinStyle).toEqual({ left: 0 })
  expect(latestTable?.getColumn('name')?.isLastPinnedLeft).toBe(false)
  expect(latestTable?.getColumn('fame')?.pinStyle).toEqual({ left: 160 })
  expect(latestTable?.getColumn('fame')?.isLastPinnedLeft).toBe(true)
  expect(latestTable?.getColumn('clears')?.pinStyle).toEqual({ right: 0 })
  expect(latestTable?.getColumn('clears')?.isFirstPinnedRight).toBe(true)

  const headerCells = [...container.querySelectorAll('thead th')]
  expect(headerCells[1]?.getAttribute('data-pinned')).toBe('left')
  expect(headerCells[1]?.getAttribute('data-pinned-edge')).toBe('true')
  expect((headerCells[1] as HTMLElement).style.left).toBe('160px')
  expect(headerCells[4]?.getAttribute('data-pinned')).toBe('right')
  expect((headerCells[4] as HTMLElement).style.right).toBe('0px')

  await act(async () => latestTable?.pinColumn('role', 'left'))
  expect(latestTable?.getColumn('role')?.pinned).toBe(false)

  await act(async () => latestTable?.pinColumn('score', 'left'))
  expect(headerLabels()).toEqual(['캐릭터', '명성', '점수', '역할', '클리어'])
  expect(latestTable?.getColumn('score')?.pinOffset).toBe(260)
  expect(latestTable?.getColumn('score')?.isLastPinnedLeft).toBe(true)
  expect(latestTable?.getColumn('fame')?.isLastPinnedLeft).toBe(false)

  await act(async () => latestTable?.setColumnPinning({ left: [], right: [] }))
  expect(tableEl?.getAttribute('data-pinned')).toBeNull()
  expect(tableEl?.style.minWidth).toBe('')

  await act(async () => latestTable?.pinColumn('clears', 'left'))
  expect(headerLabels()).toEqual(['클리어', '캐릭터', '명성', '점수', '역할'])
  expect(colWidths()).toEqual(['90px', '160px', '100px', '110px', '80px'])
  expect(
    [...container.querySelectorAll('tbody tr')[0]!.children].map((c) => c.textContent)
  ).toEqual(['2', '캐릭터1', '60000', '120', '딜러'])
  expect(latestTable?.getColumn('clears')?.pinOffset).toBe(0)
  expect(latestTable?.getColumn('clears')?.isLastPinnedLeft).toBe(true)

  await act(async () => latestTable?.setColumnPinning({ left: ['score', 'fame'], right: ['name'] }))
  expect(headerLabels()).toEqual(['점수', '명성', '역할', '클리어', '캐릭터'])
  expect(colWidths()).toEqual(['110px', '100px', '80px', '90px', '160px'])
  expect(latestTable?.getColumn('score')?.pinStyle).toEqual({ left: 0 })
  expect(latestTable?.getColumn('fame')?.pinStyle).toEqual({ left: 110 })
  expect(latestTable?.getColumn('fame')?.isLastPinnedLeft).toBe(true)
  expect(latestTable?.getColumn('name')?.pinStyle).toEqual({ right: 0 })
  expect(latestTable?.getColumn('name')?.isFirstPinnedRight).toBe(true)

  await act(async () =>
    latestTable?.setColumnPinning({ left: ['name', 'name'], right: ['name', 'clears'] })
  )
  expect(latestTable?.columnPinning).toEqual({ left: ['name'], right: ['clears'] })
  expect(headerLabels()).toEqual(['캐릭터', '명성', '점수', '역할', '클리어'])
  expect(container.querySelectorAll('tbody tr')[0]?.children.length).toBe(5)
})

it('열을 숨기거나 다시 표시해도 헤더, 너비, 셀 순서와 포커스를 유지하고 고정 경계를 갱신한다', async () => {
  await render(
    <CharacterTableHarness withFocusButton defaultColumnPinning={{ left: ['name', 'fame'] }} />
  )
  const firstCounter = container.querySelector('button')
  if (firstCounter == null) {
    throw new Error('테스트 준비: 카운터 버튼이 없습니다.')
  }

  firstCounter.focus()
  await act(async () => firstCounter.click())

  await act(async () => latestTable?.toggleColumnVisibility('name', false))
  expect(latestTable?.getColumn('name')?.visible).toBe(true)

  await act(async () => latestTable?.toggleColumnVisibility('fame', false))
  expect(headerLabels()).toEqual(['캐릭터', '점수', '역할', '클리어'])
  expect(colWidths()).toEqual(['160px', '110px', '80px', '90px'])
  expect(container.querySelector('tbody tr')?.children.length).toBe(4)
  expect(latestTable?.getColumn('name')?.isLastPinnedLeft).toBe(true)
  expect(document.activeElement).toBe(firstCounter)
  expect(firstCounter.textContent).toBe('1')

  await act(async () => latestTable?.toggleColumnVisibility('fame', true))
  expect(headerLabels()).toEqual(['캐릭터', '명성', '점수', '역할', '클리어'])
  expect(latestTable?.getColumn('fame')?.isLastPinnedLeft).toBe(true)
  expect(document.activeElement).toBe(firstCounter)
  expect(firstCounter.textContent).toBe('1')
})

it('제어 모드는 콜백으로 상태를 위임한다', async () => {
  const onSortingChange = vi.fn()
  const onColumnPinningChange = vi.fn()
  const onColumnVisibilityChange = vi.fn()

  await render(
    <CharacterTableHarness
      sorting={[{ id: 'fame', desc: true }]}
      onSortingChange={onSortingChange}
      columnPinning={{ left: ['name'] }}
      onColumnPinningChange={onColumnPinningChange}
      columnVisibility={{ role: false }}
      onColumnVisibilityChange={onColumnVisibilityChange}
    />
  )
  await act(async () => latestTable?.toggleSort('score'))
  expect(onSortingChange).toHaveBeenCalledWith([
    { id: 'fame', desc: true },
    { id: 'score', desc: true }
  ])
  expect(latestTable?.sorting).toEqual([{ id: 'fame', desc: true }])
  await act(async () => latestTable?.pinColumn('fame', 'left'))
  expect(onColumnPinningChange).toHaveBeenCalledWith({ left: ['name', 'fame'], right: [] })
  expect(latestTable?.columnPinning).toEqual({ left: ['name'], right: [] })
  await act(async () => latestTable?.setColumnPinning({ left: ['name', 'role'] }))
  expect(onColumnPinningChange).toHaveBeenLastCalledWith({ left: ['name'], right: [] })
  await act(async () => latestTable?.toggleColumnVisibility('clears', false))
  expect(onColumnVisibilityChange).toHaveBeenCalledWith({ role: false, clears: false })
  expect(latestTable?.columnVisibility).toEqual({ role: false })
})

it('비제어 모드의 연속 호출은 콜백 인자에 이전 변경을 누적한다', async () => {
  const onColumnPinningChange = vi.fn()
  const onColumnVisibilityChange = vi.fn()

  await render(
    <CharacterTableHarness
      onColumnPinningChange={onColumnPinningChange}
      onColumnVisibilityChange={onColumnVisibilityChange}
    />
  )
  await act(async () => {
    latestTable?.pinColumn('fame', 'left')
    latestTable?.pinColumn('score', 'left')
    latestTable?.toggleColumnVisibility('role', false)
    latestTable?.toggleColumnVisibility('clears', false)
  })
  expect(onColumnPinningChange).toHaveBeenLastCalledWith({ left: ['fame', 'score'], right: [] })
  expect(onColumnVisibilityChange).toHaveBeenLastCalledWith({ role: false, clears: false })
  expect(latestTable?.columnPinning).toEqual({ left: ['fame', 'score'], right: [] })
  expect(latestTable?.columnVisibility).toEqual({ role: false, clears: false })
})

it('비제어 모드는 reset으로 초기값에 복원한다', async () => {
  await render(
    <CharacterTableHarness
      defaultSorting={[{ id: 'fame', desc: true }]}
      defaultColumnPinning={{ left: ['name'] }}
      defaultColumnVisibility={{ role: false }}
    />
  )
  await act(async () => latestTable?.toggleSort('score'))
  await act(async () => latestTable?.pinColumn('fame', 'left'))
  await act(async () => latestTable?.toggleColumnVisibility('clears', false))
  expect(latestTable?.sorting).toHaveLength(2)
  expect(latestTable?.columnPinning.left).toEqual(['name', 'fame'])
  expect(latestTable?.getColumn('clears')?.visible).toBe(false)

  await act(async () => latestTable?.reset())
  expect(latestTable?.sorting).toEqual([{ id: 'fame', desc: true }])
  expect(latestTable?.columnPinning).toEqual({ left: ['name'], right: [] })
  expect(latestTable?.getColumn('role')?.visible).toBe(false)
  expect(latestTable?.getColumn('clears')?.visible).toBe(true)
})

function FilterTableHarness({
  defaultGlobalFilter,
  globalFilter,
  onGlobalFilterChange,
  defaultColumnFilters,
  columnFilters,
  onColumnFiltersChange,
  defaultSorting,
  empty
}: {
  defaultGlobalFilter?: string
  globalFilter?: string
  onGlobalFilterChange?: (value: string) => void
  defaultColumnFilters?: readonly TableColumnFilter[]
  columnFilters?: readonly TableColumnFilter[]
  onColumnFiltersChange?: (filters: TableColumnFilter[]) => void
  defaultSorting?: readonly TableSort[]
  empty?: ReactNode
}) {
  const table = useDataTable<CharacterRow>({
    data: MULTI_SORT_ROWS,
    getRowId: (row) => row.id,
    defaultGlobalFilter,
    globalFilter,
    onGlobalFilterChange,
    globalFilterFn: (row, query) => row.name.toLowerCase().includes(query.trim().toLowerCase()),
    defaultColumnFilters,
    columnFilters,
    onColumnFiltersChange,
    defaultSorting,
    multiSort: true,
    columns: [
      {
        id: 'name',
        size: 160,
        header: <th scope="col">캐릭터</th>,
        cell: (row) => <th scope="row">{row.name}</th>
      },
      {
        id: 'fame',
        size: 100,
        sortValue: (row) => row.fame,
        filterFn: (row, minFame) => {
          if (typeof minFame !== 'number') {
            return true
          }

          return row.fame != null && !Number.isNaN(row.fame) && row.fame >= minFame
        },
        header: <th scope="col">명성</th>,
        cell: (row) => <td>{row.fame == null || Number.isNaN(row.fame) ? '—' : row.fame}</td>
      },
      {
        id: 'role',
        size: 80,
        filterValue: (row) => row.role,
        header: <th scope="col">역할</th>,
        cell: (row) => <td>{row.role}</td>
      },
      {
        id: 'clears',
        size: 90,
        filterValue: (row) => row.clears,
        header: <th scope="col">클리어</th>,
        cell: (row) => <td>{row.clears}</td>
      }
    ]
  })

  latestTable = table

  return <DataTable table={table} fixed empty={empty} aria-label="필터 캐릭터 목록" />
}

it('검색어와 열별 필터를 조합하고 한 조건만 지워도 다른 조건과 정렬을 유지한다', async () => {
  await render(
    <FilterTableHarness
      defaultSorting={[{ id: 'fame', desc: true }]}
      empty={<p className="state">결과 없음</p>}
    />
  )
  expect(latestTable?.totalRowCount).toBe(7)
  expect(latestTable?.filteredRowCount).toBe(7)
  expect(latestTable?.hasActiveFilters).toBe(false)

  await act(async () => {
    latestTable?.setColumnFilter('role', '딜러')
    latestTable?.setColumnFilter('fame', 0)
  })
  expect(latestTable?.hasActiveFilters).toBe(true)
  expect(latestTable?.getColumn('fame')?.filterValue).toBe(0)
  expect(rowIds()).toEqual(['c1', 'c3'])

  await act(async () => latestTable?.setColumnFilter('fame', null))
  expect(latestTable?.getColumn('role')?.filterValue).toBe('딜러')
  expect(rowIds()).toEqual(['c1', 'c3', 'c4', 'c7'])

  await act(async () => latestTable?.setColumnFilter('clears', 0))
  expect(rowIds()).toEqual(['c4'])

  await act(async () => latestTable?.setGlobalFilter('   '))
  expect(rowIds()).toEqual(['c4'])

  await act(async () => latestTable?.setGlobalFilter('캐릭터1'))
  expect(rowIds()).toEqual([])
  expect(latestTable?.filteredRowCount).toBe(0)
  expect(latestTable?.totalRowCount).toBe(7)
  const emptyCell = container.querySelector('tbody td') as HTMLElement | null
  expect(emptyCell?.getAttribute('colspan')).toBe('4')
  expect(emptyCell?.style.overflow).toBe('visible')
  expect(emptyCell?.textContent).toBe('결과 없음')

  await act(async () => latestTable?.clearFilters())
  expect(latestTable?.globalFilter).toBe('')
  expect(latestTable?.columnFilters).toEqual([])
  expect(latestTable?.hasActiveFilters).toBe(false)
  expect(latestTable?.sorting).toEqual([{ id: 'fame', desc: true }])
  expect(rowIds()).toEqual(['c1', 'c2', 'c3', 'c5', 'c4', 'c6', 'c7'])
})

it('필터의 제어 모드와 비제어 연속 호출, reset 복원이 동작한다', async () => {
  const onGlobalFilterChange = vi.fn()
  const onColumnFiltersChange = vi.fn()

  await render(
    <FilterTableHarness
      globalFilter="캐릭터"
      onGlobalFilterChange={onGlobalFilterChange}
      columnFilters={[{ id: 'role', value: '버퍼' }]}
      onColumnFiltersChange={onColumnFiltersChange}
    />
  )
  await act(async () => {
    latestTable?.setGlobalFilter('캐릭터2')
    latestTable?.setColumnFilter('clears', 2)
  })
  expect(onGlobalFilterChange).toHaveBeenCalledWith('캐릭터2')
  expect(onColumnFiltersChange).toHaveBeenCalledWith([
    { id: 'role', value: '버퍼' },
    { id: 'clears', value: 2 }
  ])
  expect(latestTable?.globalFilter).toBe('캐릭터')
  expect(latestTable?.columnFilters).toEqual([{ id: 'role', value: '버퍼' }])

  await act(async () => root.render(null))
  onGlobalFilterChange.mockClear()
  onColumnFiltersChange.mockClear()

  await render(
    <FilterTableHarness
      defaultGlobalFilter="캐릭터"
      defaultColumnFilters={[{ id: 'role', value: '딜러' }]}
      onGlobalFilterChange={onGlobalFilterChange}
      onColumnFiltersChange={onColumnFiltersChange}
    />
  )
  await act(async () => {
    latestTable?.setColumnFilter('fame', 60000)
    latestTable?.setColumnFilter('clears', 3)
  })
  expect(onColumnFiltersChange).toHaveBeenLastCalledWith([
    { id: 'role', value: '딜러' },
    { id: 'fame', value: 60000 },
    { id: 'clears', value: 3 }
  ])
  expect(rowIds()).toEqual(['c3'])

  await act(async () => latestTable?.reset())
  expect(latestTable?.globalFilter).toBe('캐릭터')
  expect(latestTable?.columnFilters).toEqual([{ id: 'role', value: '딜러' }])
  expect(rowIds()).toEqual(['c1', 'c3', 'c4', 'c7'])
})

it('필터할 수 없는 열과 false 값, 전역 검색 대상 없는 열을 안전하게 구분한다', async () => {
  type BoolRow = { id: string; label: string; active: boolean; score: number }
  const rows: BoolRow[] = [
    { id: 'a', label: '하나', active: true, score: 10 },
    { id: 'b', label: '둘', active: false, score: 20 }
  ]
  const holder: { current: DataTableResult<BoolRow> | null } = { current: null }

  function BoolTable() {
    const table = useDataTable<BoolRow>({
      data: rows,
      getRowId: (row) => row.id,
      columns: [
        { id: 'label', enableGlobalFilter: true, header: <th scope="col">이름</th> },
        { id: 'score', header: <th scope="col">점수</th> },
        {
          id: 'active',
          filterValue: (row) => row.active,
          header: <th scope="col">활성</th>
        }
      ]
    })
    holder.current = table

    return <DataTable table={table} />
  }

  await render(<BoolTable />)
  await act(async () => {
    holder.current?.setColumnFilter('score', 10)
    holder.current?.setGlobalFilter('하나')
  })
  expect(holder.current?.columnFilters).toEqual([])
  expect(holder.current?.hasActiveFilters).toBe(false)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['a', 'b'])

  await act(async () => holder.current?.setColumnFilter('active', false))
  expect(holder.current?.hasActiveFilters).toBe(true)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['b'])
})

it('행 선택과 펼침이 정렬과 필터를 거쳐도 같은 행 ID에 유지되고 전체 선택은 필터된 행에만 적용된다', async () => {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }

  function InteractiveTable({
    rows = MULTI_SORT_ROWS,
    singleExpand = false
  }: {
    rows?: readonly CharacterRow[]
    singleExpand?: boolean
  }) {
    const table = useDataTable<CharacterRow>({
      data: rows,
      getRowId: (row) => row.id,
      enableRowSelection: true,
      enableExpanding: true,
      singleExpand,
      multiSort: true,
      columns: [
        {
          id: 'name',
          size: 140,
          header: <th scope="col">캐릭터</th>,
          cell: (row) => <th scope="row">{row.name}</th>
        },
        {
          id: 'role',
          size: 80,
          filterValue: (row) => row.role,
          header: <th scope="col">역할</th>,
          cell: (row) => <td>{row.role}</td>
        },
        {
          id: 'fame',
          size: 100,
          sortValue: (row) => row.fame,
          header: <th scope="col">명성</th>,
          cell: (row) => <td>{row.fame != null && !Number.isNaN(row.fame) ? row.fame : '—'}</td>
        }
      ]
    })
    holder.current = table

    return (
      <DataTable
        table={table}
        fixed
        renderDetail={(row) => <div data-detail-id={row.id}>{row.original.name} 상세</div>}
      />
    )
  }

  await render(<InteractiveTable />)
  expect(container.querySelector('tr[data-detail]')).toBeNull()
  await act(async () => {
    holder.current?.toggleRowSelected('c2', true)
    holder.current?.toggleRowExpanded('c2', true)
  })
  expect(holder.current?.selectedRows.map((row) => row.id)).toEqual(['c2'])
  expect(holder.current?.hiddenSelectedCount).toBe(0)
  expect(container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('캐릭터2')
  expect(
    container.querySelector(
      'tr[data-detail] > td > .collapsible-panel[data-open] [data-detail-id="c2"]'
    )?.textContent
  ).toBe('캐릭터2 상세')

  await act(async () => holder.current?.toggleSort('fame', false))
  expect(holder.current?.selectedRows.map((row) => row.id)).toEqual(['c2'])
  expect(container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('캐릭터2')
  expect(container.querySelector('[data-detail-id="c2"]')?.textContent).toBe('캐릭터2 상세')

  await act(async () => holder.current?.setColumnFilter('role', '딜러'))
  expect(holder.current?.selectedRows).toEqual([])
  expect(holder.current?.hiddenSelectedCount).toBe(1)
  expect(holder.current?.isAllFilteredRowsSelected).toBe(false)
  expect(holder.current?.isSomeFilteredRowsSelected).toBe(false)

  await act(async () => holder.current?.toggleAllFilteredRowsSelected(true))
  expect(holder.current?.isAllFilteredRowsSelected).toBe(true)
  expect(holder.current?.selectedRows.map((row) => row.id)).toEqual(['c1', 'c3', 'c4', 'c7'])
  expect(holder.current?.hiddenSelectedCount).toBe(1)

  await act(async () => holder.current?.toggleAllFilteredRowsSelected(false))
  expect(holder.current?.selectedRows).toEqual([])
  expect(holder.current?.hiddenSelectedCount).toBe(1)

  await render(<InteractiveTable rows={MULTI_SORT_ROWS.filter((row) => row.id !== 'c2')} />)
  expect(holder.current?.hiddenSelectedCount).toBe(0)

  await render(<InteractiveTable rows={MULTI_SORT_ROWS} singleExpand />)
  await act(async () => {
    holder.current?.toggleRowExpanded('c1', true)
    holder.current?.toggleRowExpanded('c3', true)
  })
  expect(holder.current?.expanded).toEqual({ c3: true })

  await act(async () => holder.current?.reset())
  expect(holder.current?.rowSelection).toEqual({})
  expect(holder.current?.expanded).toEqual({})
})

it('선택과 펼침의 제어 모드는 콜백으로 상태를 위임한다', async () => {
  const onRowSelectionChange = vi.fn<(next: TableRowSelection) => void>()
  const onExpandedChange = vi.fn<(next: TableExpanded) => void>()
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }

  function ControlledTable() {
    const table = useDataTable<CharacterRow>({
      data: MULTI_SORT_ROWS.slice(0, 2),
      getRowId: (row) => row.id,
      enableRowSelection: true,
      enableExpanding: true,
      singleExpand: true,
      rowSelection: { c1: true },
      onRowSelectionChange,
      expanded: { c1: true, c2: true },
      onExpandedChange,
      columns: [
        { id: 'name', header: <th scope="col">캐릭터</th>, cell: (row) => <td>{row.name}</td> }
      ]
    })
    holder.current = table

    return <DataTable table={table} />
  }

  await render(<ControlledTable />)
  expect(holder.current?.expanded).toEqual({ c1: true })

  await act(async () => {
    holder.current?.toggleRowSelected('c2', true)
    holder.current?.toggleRowExpanded('c2', true)
  })
  expect(onRowSelectionChange).toHaveBeenCalledWith({ c1: true, c2: true })
  expect(onExpandedChange).toHaveBeenCalledWith({ c2: true })
  expect(holder.current?.rowSelection).toEqual({ c1: true })
  expect(holder.current?.expanded).toEqual({ c1: true })
})

it('선택과 펼침의 비제어 모드는 reset으로 초기값을 복원하고 비활성 행을 선택에서 제외한다', async () => {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }

  function DefaultTable({ allowC1 }: { allowC1: boolean }) {
    const table = useDataTable<CharacterRow>({
      data: MULTI_SORT_ROWS.slice(0, 2),
      getRowId: (row) => row.id,
      enableRowSelection: (row) => allowC1 || row.id !== 'c1',
      enableExpanding: (row) => allowC1 || row.id !== 'c1',
      defaultRowSelection: { c1: true },
      defaultExpanded: { c1: true },
      columns: [
        { id: 'name', header: <th scope="col">캐릭터</th>, cell: (row) => <td>{row.name}</td> }
      ]
    })
    holder.current = table

    return <DataTable table={table} />
  }

  await render(<DefaultTable allowC1 />)
  expect(holder.current?.selectedRows.map((row) => row.id)).toEqual(['c1'])
  expect(holder.current?.rows[0]?.expanded).toBe(true)

  await render(<DefaultTable allowC1={false} />)
  expect(holder.current?.selectedRows).toEqual([])
  expect(holder.current?.rows[0]?.selected).toBe(false)
  expect(holder.current?.rows[0]?.expanded).toBe(false)

  await render(<DefaultTable allowC1 />)
  await act(async () => {
    holder.current?.toggleRowSelected('c2', true)
    holder.current?.toggleRowExpanded('c2', true)
  })
  await act(async () => holder.current?.reset())
  expect(holder.current?.rowSelection).toEqual({ c1: true })
  expect(holder.current?.expanded).toEqual({ c1: true })
})

it('페이지 이동은 필터 줄어듦을 보정하고 상세 펼침, 다른 페이지 선택 개수를 분리하며 reset으로 복원한다', async () => {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }

  function PaginatedHarness() {
    const table = useDataTable<CharacterRow>({
      data: MULTI_SORT_ROWS,
      getRowId: (row) => row.id,
      enableRowSelection: true,
      enableExpanding: true,
      defaultPagination: { pageIndex: 0, pageSize: 3 },
      columns: [
        {
          id: 'name',
          header: <th scope="col">캐릭터</th>,
          cell: (row) => <th scope="row">{row.name}</th>
        },
        {
          id: 'role',
          filterValue: (row) => row.role,
          header: <th scope="col">역할</th>,
          cell: (row) => <td>{row.role}</td>
        }
      ]
    })
    holder.current = table

    return (
      <DataTable
        table={table}
        renderDetail={(row) => <div data-detail-id={row.id}>{row.original.name} 상세</div>}
      />
    )
  }

  await render(<PaginatedHarness />)
  expect(holder.current?.pageCount).toBe(3)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c1', 'c2', 'c3'])

  await act(async () => {
    holder.current?.toggleRowSelected('c1', true)
    holder.current?.toggleRowExpanded('c1', true)
  })
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c1', 'c2', 'c3'])
  expect(container.querySelector('[data-detail-id="c1"]')?.textContent).toBe('캐릭터1 상세')

  await act(async () => holder.current?.setPageIndex(2))
  expect(holder.current?.pagination.pageIndex).toBe(2)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c7'])
  expect(holder.current?.selectedRows).toEqual([])
  expect(holder.current?.hiddenSelectedCount).toBe(0)
  expect(holder.current?.otherPageSelectedCount).toBe(1)
  expect(holder.current?.isAllPageRowsSelected).toBe(false)
  expect(holder.current?.isSomePageRowsSelected).toBe(false)

  await act(async () => holder.current?.toggleAllPageRowsSelected(true))
  expect(holder.current?.selectedRows.map((row) => row.id)).toEqual(['c7'])
  expect(holder.current?.isAllPageRowsSelected).toBe(true)
  expect(holder.current?.otherPageSelectedCount).toBe(1)

  await act(async () => holder.current?.toggleAllPageRowsSelected(false))
  expect(holder.current?.selectedRows).toEqual([])
  expect(holder.current?.otherPageSelectedCount).toBe(1)

  await act(async () => holder.current?.setColumnFilter('role', '버퍼'))
  expect(holder.current?.pageCount).toBe(1)
  expect(holder.current?.pagination.pageIndex).toBe(0)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c2', 'c6'])
  expect(holder.current?.hiddenSelectedCount).toBe(1)
  expect(holder.current?.otherPageSelectedCount).toBe(0)

  await act(async () => holder.current?.setPageSize(1))
  expect(holder.current?.pageCount).toBe(2)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c2'])

  await act(async () => holder.current?.setPageIndex(99))
  expect(holder.current?.pagination.pageIndex).toBe(1)
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c6'])

  await act(async () => holder.current?.reset())
  expect(holder.current?.pagination).toEqual({ pageIndex: 0, pageSize: 3 })
  expect(holder.current?.rows.map((row) => row.id)).toEqual(['c1', 'c2', 'c3'])
})

it.each([
  { width: 600, outward: 8, expected: 332 },
  { width: 80, outward: -8, expected: 128 }
])(
  '자동 너비 $width 에서 클릭과 범위 밖 조작은 무시하고 반대 방향은 경계부터 조절한다',
  async ({ width, outward, expected }) => {
    const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }
    const onColumnSizingChange = vi.fn()

    function AutoWidthTable() {
      const table = useDataTable<CharacterRow>({
        data: MULTI_SORT_ROWS,
        getRowId: (row) => row.id,
        enableColumnResizing: true,
        onColumnSizingChange,
        columns: [{ id: 'name', minSize: 120, maxSize: 340, header: <th scope="col">캐릭터</th> }]
      })
      holder.current = table

      return <DataTable table={table} fixed />
    }

    async function drag(delta: number) {
      await act(async () => {
        const start = new MouseEvent('mousedown', { clientX: 100 })
        holder.current!.getColumn('name')!.resizeHandler(start, width)
      })
      if (delta !== 0) {
        await act(async () => {
          document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100 + delta }))
        })
      }

      await act(async () => {
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: 100 + delta }))
      })
      expect(holder.current!.getColumn('name')!.isResizing).toBe(false)
    }

    await render(<AutoWidthTable />)
    await drag(0)
    expect(holder.current!.columnSizing).toEqual({})
    await drag(outward)
    expect(holder.current!.columnSizing).toEqual({})
    await act(async () => holder.current!.getColumn('name')!.resizeBy(0, width))
    await act(async () => holder.current!.getColumn('name')!.resizeBy(outward, width))
    expect(holder.current!.columnSizing).toEqual({})
    expect(onColumnSizingChange).not.toHaveBeenCalled()

    await drag(-outward)
    expect(holder.current!.columnSizing).toEqual({ name: expected })
    await act(async () => holder.current!.resetColumnLayout())
    expect(holder.current!.columnSizing).toEqual({})
    await act(async () => holder.current!.getColumn('name')!.resizeBy(-outward, width))
    expect(holder.current!.columnSizing).toEqual({ name: expected })
  }
)

async function renderResizeTable(controlled: boolean, initial: Record<string, number> = {}) {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }
  const onChange = vi.fn()

  function ResizeTable() {
    const [sizing, setSizing] = useState(initial)
    const table = useDataTable<CharacterRow>({
      data: MULTI_SORT_ROWS,
      getRowId: (row) => row.id,
      enableColumnResizing: true,
      defaultColumnSizing: initial,
      columnSizing: controlled ? sizing : undefined,
      onColumnSizingChange(next) {
        onChange(next)
        if (controlled) {
          setSizing(next)
        }
      },
      columns: [{ id: 'name', minSize: 120, maxSize: 340, header: <th scope="col">캐릭터</th> }]
    })
    holder.current = table

    return <DataTable table={table} fixed />
  }

  await render(<ResizeTable />)

  return {
    column: () => holder.current!.getColumn('name')!,
    sizing: () => holder.current!.columnSizing,
    onChange
  }
}

it.each([
  { controlled: false, width: 200, initial: undefined, moved: 180, end: 0 },
  { controlled: true, width: 200, initial: { name: 200 }, moved: 180, end: 0 },
  { controlled: true, width: 600, initial: undefined, moved: 320, end: 0 },
  { controlled: false, width: 600, initial: undefined, moved: 320, end: 10 },
  { controlled: true, width: 80, initial: undefined, moved: 140, end: -10 }
])(
  '너비 $width 에서 드래그 후 시작점이나 범위 밖으로 돌아가면 원래 너비를 복원한다 (제어 모드 $controlled, 이동량 $end)',
  async ({ controlled, width, initial, moved, end }) => {
    const { column, sizing } = await renderResizeTable(controlled, initial)
    await act(async () =>
      column().resizeHandler(new MouseEvent('mousedown', { clientX: 100 }), width)
    )
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: width === 80 ? 120 : 80 }))
    })
    expect(sizing()).toEqual({ name: moved })
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100 + end }))
    })
    const duringDrag = sizing()
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: 100 + end }))
    })
    expect(duringDrag).toEqual(initial ?? {})
    expect(sizing()).toEqual(initial ?? {})
    expect(column().isResizing).toBe(false)
  }
)

it('제어 모드에서 부모가 다시 렌더링되기 전에 드래그 방향을 바꾸면 상한을 넘던 자동 너비를 복원한다', async () => {
  const { column, sizing, onChange } = await renderResizeTable(true)
  await act(async () => {
    column().resizeHandler(new MouseEvent('mousedown', { clientX: 100 }), 600)
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 80 }))
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 110 }))
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 110 }))
  })

  expect(onChange.mock.calls).toStrictEqual([[{ name: 320 }], [{}]])
  expect(sizing()).toStrictEqual({})
})

it.each(['touchcancel', 'unmount'])(
  '%s 후 터치 이동은 열 너비에 영향을 주지 않는다',
  async (end) => {
    const { column, sizing, onChange } = await renderResizeTable(false)
    function touch(type: string, clientX: number) {
      return Object.assign(new Event(type), { touches: [{ clientX }] })
    }

    await act(async () => column().resizeHandler(touch('touchstart', 100), 200))
    await act(async () => {
      document.dispatchEvent(touch('touchmove', 120))
    })
    expect(column().isResizing).toBe(true)
    expect(sizing()).toEqual({ name: 220 })
    if (end === 'touchcancel') {
      await act(async () => {
        document.dispatchEvent(new Event('touchcancel'))
      })
      expect(column().isResizing).toBe(false)
    } else {
      await render(null)
    }

    await act(async () => {
      document.dispatchEvent(touch('touchmove', 150))
    })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(sizing()).toEqual({ name: 220 })
  }
)

it('열 순서 이동, 너비 조절, 고정 열 오프셋 갱신과 레이아웃 초기화가 동작한다', async () => {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }

  function LayoutTable() {
    const data = MULTI_SORT_ROWS.slice(0, 2)
    const table = useDataTable<CharacterRow>({
      data,
      getRowId: (row) => row.id,
      enableColumnResizing: true,
      defaultColumnPinning: { left: ['name'] },
      defaultColumnOrder: ['name', 'role', 'fame', 'score'],
      columns: [
        {
          id: 'name',
          size: 160,
          minSize: 120,
          maxSize: 220,
          enableHiding: false,
          enableReordering: false,
          col: <col className="w-[160px]" />,
          header: <th scope="col">캐릭터</th>,
          cell: (row) => <th scope="row">{row.name}</th>
        },
        {
          id: 'role',
          size: 80,
          minSize: 60,
          maxSize: 140,
          col: <col className="max-sm:hidden" />,
          header: <th scope="col">역할</th>,
          cell: (row) => <td>{row.role}</td>
        },
        {
          id: 'fame',
          size: 100,
          minSize: 80,
          maxSize: 160,
          col: <col className="w-[100px]" />,
          header: <th scope="col">명성</th>,
          cell: (row) => <td>{row.fame ?? '—'}</td>
        },
        {
          id: 'score',
          size: 100,
          minSize: 80,
          maxSize: 160,
          header: <th scope="col">점수</th>,
          cell: (row) => <td>{row.score ?? '—'}</td>
        }
      ]
    })
    holder.current = table

    return <DataTable table={table} fixed />
  }

  await render(<LayoutTable />)
  expect(holder.current?.totalWidth).toBe(440)
  expect(holder.current?.visibleColumns.map((column) => column.id)).toEqual([
    'name',
    'role',
    'fame',
    'score'
  ])

  await act(async () => {
    holder.current?.moveColumn('name', 'fame')
    holder.current?.moveColumn('score', 'role')
  })
  expect(holder.current?.visibleColumns.map((column) => column.id)).toEqual([
    'name',
    'score',
    'role',
    'fame'
  ])

  await act(async () => {
    holder.current?.resizeColumn('name', 999)
    holder.current?.resizeColumn('role', 120)
    holder.current?.toggleColumnVisibility('fame', false)
  })
  expect(holder.current?.getColumn('name')?.size).toBe(220)
  expect(holder.current?.getColumn('role')?.size).toBe(120)
  expect(holder.current?.totalWidth).toBe(440)
  expect(holder.current?.visibleColumns.map((column) => column.id)).toEqual([
    'name',
    'score',
    'role'
  ])
  const cols = [...container.querySelectorAll('colgroup col')]
  expect((cols[0] as HTMLElement).style.width).toBe('220px')
  expect((cols[2] as HTMLElement).style.width).toBe('120px')
  expect(cols[2]?.className).toBe('max-sm:hidden')

  await act(async () => holder.current?.resetColumnLayout())
  expect(holder.current?.visibleColumns.map((column) => column.id)).toEqual([
    'name',
    'role',
    'fame',
    'score'
  ])
  expect(holder.current?.getColumn('name')?.size).toBe(160)
  expect(holder.current?.getColumn('role')?.size).toBe(80)
  expect(holder.current?.totalWidth).toBe(440)
})

it('열 순서와 너비 제어 모드는 콜백으로 위임하고 고정 열 너비 변경을 오프셋에 반영한다', async () => {
  const onColumnOrderChange = vi.fn()
  const onColumnSizingChange = vi.fn()
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }

  function ControlledLayout({ firstWidth }: { firstWidth: number }) {
    const data = MULTI_SORT_ROWS.slice(0, 1)
    const table = useDataTable<CharacterRow>({
      data,
      getRowId: (row) => row.id,
      enableColumnResizing: true,
      columnPinning: { left: ['name', 'role'] },
      columnOrder: ['name', 'role', 'fame'],
      onColumnOrderChange,
      columnSizing: { name: firstWidth },
      onColumnSizingChange,
      columns: [
        { id: 'name', size: 120, minSize: 80, maxSize: 200, header: <th scope="col">캐릭터</th> },
        { id: 'role', size: 80, header: <th scope="col">역할</th> },
        { id: 'fame', size: 100, header: <th scope="col">명성</th> }
      ]
    })
    holder.current = table

    return <DataTable table={table} fixed />
  }

  await render(<ControlledLayout firstWidth={150} />)
  expect(holder.current?.getColumn('role')?.pinOffset).toBe(150)

  await render(<ControlledLayout firstWidth={180} />)
  expect(holder.current?.getColumn('role')?.pinOffset).toBe(180)

  await act(async () => {
    holder.current?.setColumnOrder(['name', 'fame', 'role'])
    holder.current?.resizeColumn('name', 190)
  })
  expect(onColumnOrderChange).toHaveBeenCalledWith(['name', 'fame', 'role'])
  expect(onColumnSizingChange).toHaveBeenCalledWith({ name: 190 })
  expect(holder.current?.columnSizing).toEqual({ name: 180 })
})

it('기본값, 초기화, 제어 모드에서 같은 열 너비 제한을 적용한다', async () => {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }
  const defaults = { name: 0, score: 999, role: 90, unknown: 85 }

  function LayoutTable({ controlled = false }: { controlled?: boolean }) {
    const table = useDataTable<CharacterRow>({
      data: [],
      getRowId: (row) => row.id,
      enableColumnResizing: true,
      defaultColumnSizing: defaults,
      columnSizing: controlled ? { ...defaults, name: 999, score: -1 } : undefined,
      columns: [
        { id: 'name', size: 160, minSize: 120, maxSize: 220 },
        { id: 'role', size: 80, enableResizing: false },
        { id: 'score', size: 100 }
      ]
    })
    holder.current = table

    return <DataTable table={table} fixed />
  }

  await render(<LayoutTable />)
  expect(holder.current?.columnSizing).toEqual({ name: 120, score: 480 })
  expect(holder.current?.totalWidth).toBe(680)

  await act(async () => holder.current?.setColumnSizing({ name: 160 }))
  expect(holder.current?.columnSizing).toEqual({ name: 160 })
  await act(async () => holder.current?.resetColumnLayout())
  expect(holder.current?.columnSizing).toEqual({ name: 120, score: 480 })

  await act(async () => holder.current?.setColumnSizing({ score: 100 }))
  expect(holder.current?.columnSizing).toEqual({ score: 100 })
  await act(async () => holder.current?.reset())
  expect(holder.current?.columnSizing).toEqual({ name: 120, score: 480 })

  await render(<LayoutTable controlled />)
  expect(holder.current?.columnSizing).toEqual({ name: 220, score: 48 })
  expect(holder.current?.totalWidth).toBe(348)
  await act(async () => holder.current?.reset())
  expect(holder.current?.columnSizing).toEqual({ name: 220, score: 48 })
})

it('setColumnSizing은 0과 음수, 상한을 넘는 너비를 제한하고 고정 너비 열과 없는 열은 무시한다', async () => {
  const holder: { current: DataTableResult<CharacterRow> | null } = { current: null }
  const onColumnSizingChange = vi.fn()

  function LayoutTable() {
    const table = useDataTable<CharacterRow>({
      data: [],
      getRowId: (row) => row.id,
      enableColumnResizing: true,
      onColumnSizingChange,
      columns: [
        { id: 'name', size: 160, minSize: 120, maxSize: 220, header: <th>캐릭터</th> },
        { id: 'role', size: 80, enableResizing: false, header: <th>역할</th> },
        { id: 'score', size: 100, header: <th>점수</th> }
      ]
    })
    holder.current = table

    return <DataTable table={table} fixed />
  }

  await render(<LayoutTable />)
  await act(async () =>
    holder.current?.setColumnSizing({ name: 0, score: -10, role: 90, unknown: 120 })
  )
  expect(holder.current?.columnSizing).toEqual({ name: 120, score: 48 })
  expect(onColumnSizingChange).toHaveBeenCalledWith({ name: 120, score: 48 })

  await act(async () =>
    holder.current?.setColumnSizing(({ name, score }) => ({
      name: (name ?? 0) + 500,
      score: (score ?? 0) + 500
    }))
  )
  expect(holder.current?.columnSizing).toEqual({ name: 220, score: 480 })
})
