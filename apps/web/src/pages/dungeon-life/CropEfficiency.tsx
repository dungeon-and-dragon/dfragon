import { useState } from 'react'
import { SortableHeading, type SortDirection } from '#shared/ui/SortableHeading'
import type { DungeonLifeCatalog } from './catalog'
import { type Entries, type Entry, formatSeal } from './entries'
import { ItemLabel } from './ItemLabel'
import { CatalogSelect } from './CatalogSelect'

type Crop = DungeonLifeCatalog['crops'][number]

const COLUMNS = [
  ['name', '작물'],
  ['packPrice', '봉투(3개)'],
  ['seed', '씨앗 1개'],
  ['seconds', '재배 시간'],
  ['points', '활동 포인트'],
  ['sale', '판매가'],
  ['profit', '순이익'],
  ['point', '1P당 순이익']
] as const
const COMPACT_COLUMNS = [
  ['name', '작물', '', ''],
  ['seed', '씨앗 1개', 'packPrice', '봉투(3개)'],
  ['seconds', '재배 시간', 'points', '활동 포인트'],
  ['sale', '판매가', 'profit', '순이익'],
  ['point', '1P당 순이익', '', '']
] as const
const MOBILE_SORT = [
  { value: 'point', label: '1P당 순이익순' },
  { value: 'profit', label: '순이익순' }
]

type Column = (typeof COLUMNS)[number][0]

function calculateCropEfficiency(crop: Crop) {
  const seed = crop.packPrice / crop.count
  const profit = crop.sale - seed
  const point = profit / crop.points

  return { ...crop, seed, profit, point }
}

type CropEfficiencyRow = ReturnType<typeof calculateCropEfficiency>

function formatCell(row: CropEfficiencyRow, column: Exclude<Column, 'name'>): string {
  if (column === 'points') {
    return `${row.points}P`
  }

  if (column === 'seconds') {
    const minutes = Math.floor(row.seconds / 60)
    const seconds = row.seconds % 60

    if (seconds) {
      return `${minutes}분 ${seconds}초`
    }

    return `${minutes}분`
  }

  return formatSeal(row[column])
}

function defaultDirection(column: Column): SortDirection {
  if (['name', 'packPrice', 'seed', 'seconds', 'points'].includes(column)) {
    return 'ascending'
  }

  return 'descending'
}

export function CropEfficiency({
  catalog,
  entries,
  openEntry,
  compact
}: {
  catalog: DungeonLifeCatalog
  entries: Entries
  openEntry: (entry: Entry) => void
  compact: boolean
}) {
  const [sort, setSort] = useState<{ column: Column; direction: SortDirection }>({
    column: 'point',
    direction: 'descending'
  })
  const column = compact && sort.column !== 'profit' ? 'point' : sort.column
  const direction = compact ? 'descending' : sort.direction
  const rows = catalog.crops.map(calculateCropEfficiency)
  const leading =
    column === 'profit' || column === 'point'
      ? Math.max(...rows.map((row) => row[column]))
      : undefined
  const columns = compact ? COMPACT_COLUMNS : COLUMNS
  const activeText = 'font-semibold text-signal'
  const cellPadding = compact ? 'px-1!' : ''

  rows.sort((a, b) => {
    const compare = column === 'name' ? a.name.localeCompare(b.name, 'ko') : a[column] - b[column]
    const ordered = direction === 'ascending' ? compare : -compare

    if (ordered) {
      return ordered
    }

    const timeDifference = a.seconds - b.seconds

    if (timeDifference) {
      return timeDifference
    }

    return a.name.localeCompare(b.name, 'ko')
  })

  function toggleSort(next: Column) {
    const reverse = direction === 'ascending' ? 'descending' : 'ascending'
    const nextDirection = next === column ? reverse : defaultDirection(next)

    setSort({ column: next, direction: nextDirection })
  }

  function selectMobileSort(next: string) {
    setSort({ column: next === 'profit' ? 'profit' : 'point', direction: 'descending' })
  }

  return (
    <section aria-label="작물 효율" className="px-2 pb-2 md:px-3 md:pb-3">
      <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div className="flex flex-wrap items-center gap-x-2">
          <h2 className="m-0 text-base font-semibold max-md:sr-only">작물 효율</h2>
          <span className="text-xs text-fg-muted">텃밭 1칸, 일반 판매</span>
          <span className="basis-full text-xs text-fg-muted md:basis-auto">
            순이익 = 판매가 − 씨앗값
          </span>
        </div>
        {compact && (
          <CatalogSelect
            label="정렬 기준"
            items={MOBILE_SORT}
            value={column}
            onChange={selectMobileSort}
          />
        )}
      </div>
      <div className="table-scroll">
        <table aria-label="작물 효율" className="table">
          <thead className="bg-surface">
            <tr>
              {columns.map(([key, label, secondary, secondaryLabel]) => {
                function sortColumn() {
                  toggleSort(key)
                }

                if (compact) {
                  return (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={column === key || column === secondary ? direction : undefined}
                      className={`${cellPadding} ${key === 'name' ? '' : 'table-num'}`}
                    >
                      {label}
                      {secondaryLabel && <span className="block">{secondaryLabel}</span>}
                    </th>
                  )
                }

                return (
                  <SortableHeading
                    key={key}
                    className={key === 'name' ? '' : 'table-num'}
                    label={label}
                    direction={direction}
                    sorted={column === key}
                    onSort={sortColumn}
                  />
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const crop = entries.materialByName.get(row.name)
              const best =
                leading !== undefined && direction === 'descending' && row[column] === leading

              function openCrop() {
                if (crop) {
                  openEntry(crop)
                }
              }

              return (
                <tr
                  key={row.name}
                  className={
                    best
                      ? 'bg-web-pale [&>th:first-child]:border-l-2 [&>th:first-child]:border-l-signal'
                      : undefined
                  }
                >
                  {columns.map(([key, , secondary]) =>
                    key === 'name' ? (
                      <th
                        key={key}
                        scope="row"
                        className={`${cellPadding} text-left max-md:text-xs`}
                      >
                        {crop ? (
                          <button
                            type="button"
                            className="focus-ring-inset link flex min-h-control-sm cursor-pointer items-center"
                            aria-label={`${row.name} 재료 도감`}
                            onClick={openCrop}
                          >
                            <ItemLabel item={crop.item} pics={catalog.pics} compact={compact} />
                          </button>
                        ) : (
                          row.name
                        )}
                      </th>
                    ) : (
                      <td key={key} className={`table-num max-md:text-xs ${cellPadding}`}>
                        <span className={column === key ? activeText : undefined}>
                          {formatCell(row, key)}
                        </span>
                        {secondary && (
                          <span
                            className={`block ${column === secondary ? activeText : 'text-fg-muted'}`}
                          >
                            {formatCell(row, secondary)}
                          </span>
                        )}
                      </td>
                    )
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
