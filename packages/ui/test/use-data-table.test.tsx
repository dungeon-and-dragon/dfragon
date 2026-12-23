import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { DataTable, useDataTable } from '../src/index'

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
