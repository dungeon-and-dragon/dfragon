import { formatNumber } from '@dfragon/lib/number-format'
import { DataTable, type TableColumn, useDataTable } from '@dfragon/ui'
import type { ItemStats } from '#entities/ranking'
import { ShareBar } from './PatchParts'
import { formatShare, shareOf } from './set-stats-bars'

type Combinations = NonNullable<ItemStats['oathCombinations']>
const COMBINATION_LIMIT = 5
const EARLY_TONES = ['text-chart-label-8', 'text-chart-label-1']
const LATE_TONES = ['text-chart-label-1', 'text-chart-label-3', 'text-chart-label-5']

function CombinationTable({
  range,
  labels,
  rows
}: {
  range: string
  labels: string[]
  rows: Combinations
}) {
  const tones = labels.length === 2 ? EARLY_TONES : LATE_TONES
  const total = rows.reduce((sum, row) => sum + row.count, 0)

  const choiceColumns = labels.map<TableColumn<Combinations[number]>>((label, index) => ({
    id: label,
    header: (
      <th scope="col" className="w-px px-1 text-center first:pl-3">
        {label}
      </th>
    ),
    cell: ({ choices }) => {
      const value = choices[index]
      const tone = value === 0 ? 'text-fg-subtle' : `${tones[index]} font-semibold`

      return (
        <td className={`px-1 text-center font-mono tabular-nums first:pl-3 ${tone}`}>
          {formatNumber(value)}
        </td>
      )
    }
  }))

  const visibleRows = rows.slice(0, COMBINATION_LIMIT)
  const table = useDataTable({
    data: visibleRows,
    getRowId: ({ choices }) => choices.join('-'),
    columns: [
      ...choiceColumns,
      {
        id: 'share',
        header: (
          <th scope="col" className="table-num">
            채택률
          </th>
        ),
        cell: ({ count }) => {
          const share = shareOf(count, total)

          return (
            <td className="table-num">
              <div className="grid grid-cols-[1fr_56px] items-center gap-2">
                <ShareBar share={share} fill="bg-chart-1" />
                <span>{formatShare(share)}</span>
              </div>
            </td>
          )
        }
      }
    ]
  })

  if (total === 0) {
    return null
  }

  return (
    <section aria-label={range}>
      <DataTable table={table} aria-label={range} />
    </section>
  )
}

export function OathUpgradeRates({ rows = [] }: { rows: ItemStats['oathCombinations'] }) {
  if (rows.length === 0) {
    return null
  }

  const early = rows.filter((row) => row.choices.length === 2)
  const late = rows.filter((row) => row.choices.length === 3)

  return (
    <section aria-label="묵언의 진의" className="@container md:col-span-2">
      <h2 className="section-title">묵언의 진의</h2>
      <div
        className={early.length > 0 && late.length > 0 ? 'grid gap-4 @min-[42rem]:grid-cols-2' : ''}
      >
        <CombinationTable range="1~4단계" labels={['최종 데미지', '쿨타임 감소']} rows={early} />
        <CombinationTable range="5~9단계" labels={['이동속도', '범위', '방어력']} rows={late} />
      </div>
    </section>
  )
}
