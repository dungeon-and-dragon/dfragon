import { useState } from 'react'
import { SortableHeading, type SortDirection } from '#shared/ui/SortableHeading'
import type { DungeonLifeCatalog } from './catalog'
import { type Entries, type Entry, formatSeal } from './entries'
import { ItemLabel } from './ItemLabel'
import { CatalogSelect } from './CatalogSelect'

type Crop = DungeonLifeCatalog['crops'][number]

type CropTableProps = {
  catalog: DungeonLifeCatalog
  entries: Entries
  openEntry: (entry: Entry) => void
  compact: boolean
}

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

const VISITOR_TABLE = '의뢰 손님 씰 주머니 교환'
const ACTIVE_TEXT = 'font-semibold text-signal'

function CropName({
  name,
  catalog,
  entries,
  openEntry,
  compact
}: CropTableProps & { name: string }) {
  const crop = entries.materialByName.get(name)

  if (!crop) {
    return name
  }

  const openCrop = () => openEntry(crop)

  return (
    <button
      type="button"
      className="focus-ring-inset link flex min-h-control-sm cursor-pointer items-center"
      aria-label={`${name} 재료 도감`}
      onClick={openCrop}
    >
      <ItemLabel item={crop.item} pics={catalog.pics} compact={compact} />
    </button>
  )
}

function visitorRows(crops: CropEfficiencyRow[]) {
  return crops
    .flatMap(({ name, visitor, seed, points, sale, seconds }) => {
      if (!visitor) {
        return []
      }

      const profit = visitor.seals - seed
      const exchange = { name, ...visitor, seconds, profit }
      const additionalProfit = visitor.seals - sale
      const profitPerPoint = profit / points

      return [{ ...exchange, additionalProfit, profitPerPoint }]
    })
    .sort(
      (a, b) =>
        b.profitPerPoint - a.profitPerPoint ||
        a.seconds - b.seconds ||
        a.name.localeCompare(b.name, 'ko')
    )
}

function VisitorCropExchanges({
  crops,
  ...props
}: CropTableProps & { crops: CropEfficiencyRow[] }) {
  const rows = visitorRows(crops)
  const { compact } = props

  if (rows.length === 0) {
    return null
  }

  return (
    <div className="mb-3">
      <h2 className="m-0 py-2 text-base font-semibold">{VISITOR_TABLE}</h2>
      <div className="table-scroll">
        <table aria-label={VISITOR_TABLE} className="table max-md:[&_:is(th,td)]:px-1!">
          <thead className="bg-surface">
            <tr>
              <th scope="col">
                작물
                {compact && <span className="block">NPC</span>}
              </th>
              {!compact && <th scope="col">NPC</th>}
              <th scope="col" className="table-num">
                교환액
                {compact && <span className="block">판매 대비 추가 이익</span>}
              </th>
              {!compact && (
                <th scope="col" className="table-num">
                  일반 판매 대비 추가 이익
                </th>
              )}
              <th scope="col" aria-sort={compact ? 'descending' : undefined} className="table-num">
                순이익
                {compact && <span className="block">1P당 순이익</span>}
              </th>
              {!compact && (
                <th scope="col" aria-sort="descending" className="table-num">
                  1P당 순이익
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, npc, seals, additionalProfit, profit, profitPerPoint }) => {
              const extra = `${additionalProfit > 0 ? '+' : ''}${formatSeal(additionalProfit)}`

              return (
                <tr key={name} className="max-md:text-xs">
                  <th scope="row" className="text-left">
                    <CropName name={name} {...props} />
                    {compact && <span className="block font-normal text-fg-muted">{npc}</span>}
                  </th>
                  {!compact && <td>{npc}</td>}
                  <td className="table-num">
                    {formatSeal(seals)}
                    {compact && <span className="block text-fg-muted">{extra}</span>}
                  </td>
                  {!compact && <td className="table-num">{extra}</td>}
                  <td className="table-num">
                    {formatSeal(profit)}
                    {compact && (
                      <span className={`block ${ACTIVE_TEXT}`}>{formatSeal(profitPerPoint)}</span>
                    )}
                  </td>
                  {!compact && (
                    <td className={`table-num ${ACTIVE_TEXT}`}>{formatSeal(profitPerPoint)}</td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function CropEfficiency({ catalog, entries, openEntry, compact }: CropTableProps) {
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
      <VisitorCropExchanges
        crops={rows}
        catalog={catalog}
        entries={entries}
        openEntry={openEntry}
        compact={compact}
      />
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
              const best =
                leading !== undefined && direction === 'descending' && row[column] === leading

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
                        <CropName
                          name={row.name}
                          catalog={catalog}
                          entries={entries}
                          openEntry={openEntry}
                          compact={compact}
                        />
                      </th>
                    ) : (
                      <td key={key} className={`table-num max-md:text-xs ${cellPadding}`}>
                        <span className={column === key ? ACTIVE_TEXT : undefined}>
                          {formatCell(row, key)}
                        </span>
                        {secondary && (
                          <span
                            className={`block ${column === secondary ? ACTIVE_TEXT : 'text-fg-muted'}`}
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
