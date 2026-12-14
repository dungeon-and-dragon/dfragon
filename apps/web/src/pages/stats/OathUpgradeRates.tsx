import type { ItemStats } from '#entities/ranking'
import { ShareBar } from './PatchParts'
import { formatShare, shareOf } from './set-stats-bars'

type Combinations = NonNullable<ItemStats['oathCombinations']>
const COMBINATION_LIMIT = 5
const integer = new Intl.NumberFormat('ko-KR')
const tones = ['text-chart-1', 'text-chart-3', 'text-chart-5']

function CombinationTable({
  range,
  labels,
  rows
}: {
  range: string
  labels: string[]
  rows: Combinations
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0)

  if (total === 0) {
    return null
  }

  return (
    <section aria-label={range}>
      <h3 className="section-title">
        {range}
        <span className="section-title-count ml-auto">표본 {integer.format(total)}명</span>
      </h3>
      <table className="table table-fixed" aria-label={range}>
        <thead>
          <tr>
            {labels.map((label) => (
              <th
                key={label}
                scope="col"
                className={`px-0 text-center ${labels.length === 2 ? 'w-[25.5%] max-md:w-[30%]' : 'w-[17%] max-md:w-[20%]'}`}
              >
                {label}
              </th>
            ))}
            <th scope="col" className="table-num">
              채택률
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, COMBINATION_LIMIT).map(({ choices, count }) => {
            const share = shareOf(count, total)

            return (
              <tr key={choices.join('-')}>
                {choices.map((value, index) => (
                  <td
                    key={labels[index]}
                    className={`px-0 text-center font-mono tabular-nums ${value === 0 ? 'text-fg-disabled' : tones[index] + ' font-semibold'}`}
                  >
                    {value}
                  </td>
                ))}
                <td className="table-num">
                  <div className="grid grid-cols-[1fr_56px] items-center gap-2">
                    <ShareBar share={share} fill="bg-chart-1" />
                    <span>{formatShare(share)}</span>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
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
    <section aria-label="묵언의 진의" className="border-t border-line">
      <h2 className="section-title bg-surface">묵언의 진의</h2>
      <div
        className={
          early.length > 0 && late.length > 0
            ? 'grid divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0'
            : ''
        }
      >
        <CombinationTable range="1~4단계" labels={['최종 데미지', '쿨타임 감소']} rows={early} />
        <CombinationTable range="5~9단계" labels={['이동속도', '범위', '방어력']} rows={late} />
      </div>
    </section>
  )
}
