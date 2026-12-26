import { useRef } from 'react'
import { ChartLegend, type LegendItem } from '#shared/ui/chart/ChartLegend'
import { ROW_BAR_GROW, useChartBarGrow } from '#shared/ui/chart/useChartBarGrow'
import { useLegendToggle } from '#shared/ui/chart/useLegendToggle'
import { guides } from './leveling-builds'

const [auction, exchange] = guides[0].plans
const legend: LegendItem[] = [
  { key: auction.label, name: auction.label, color: 'var(--color-chart-1)', mark: 'block' },
  { key: exchange.label, name: exchange.label, color: 'var(--color-chart-3)', mark: 'block' }
]

type CostRow = {
  name: string
  costs: { label: string; value: number; reference: boolean }[]
}

export function LevelingChart({ rows }: { rows: CostRow[] }) {
  const chart = useRef<HTMLDivElement>(null)
  const toggle = useLegendToggle(legend.map(({ key }) => key))
  const visible = rows.flatMap(({ costs }) =>
    costs.filter(({ label }) => !toggle.hiddenKeys.has(label))
  )
  const max = Math.max(...visible.map(({ value }) => value))
  useChartBarGrow(chart, ROW_BAR_GROW)

  return (
    <figure
      className="m-0 min-w-0 border border-line bg-surface p-3 text-fg"
      aria-label="전문직업별 마스터 비용 비교"
    >
      <figcaption className="mb-2 text-sm font-semibold">1 → M 예상 비용</figcaption>
      <ChartLegend items={legend} toggle={toggle} />
      <div
        ref={chart}
        className="grid grid-cols-[max-content_minmax(0,1fr)_max-content] gap-x-3 gap-y-3 text-xs tabular-nums md:text-sm"
      >
        {rows.map(({ name, costs }) => (
          <div key={name} className="col-span-full grid grid-cols-subgrid items-center">
            <div className="font-semibold">{name}</div>
            <div className="col-span-2 grid grid-cols-subgrid gap-y-1">
              {costs.map(({ label, value, reference }) => {
                if (toggle.hiddenKeys.has(label)) {
                  return null
                }

                const series = legend.find((item) => item.key === label)
                const color = series?.color ?? 'var(--color-chart-base)'
                const width = `${(value / max) * 100}%`

                return (
                  <div
                    key={label}
                    data-chart-item=""
                    className="col-span-full grid grid-cols-subgrid items-center"
                  >
                    {series && <span className="sr-only">{label}</span>}
                    <span className="h-[10px] bg-inset">
                      <span
                        key={width}
                        data-chart-mark=""
                        data-chart-grow-to={width}
                        className="block h-full w-(--bar-width)"
                        style={{ '--bar-width': width, backgroundColor: color }}
                      />
                    </span>
                    <span className="text-right">
                      {!series && <span className="mr-1 text-xs text-fg-muted">{label}</span>}
                      {reference && <span className="mr-1 text-xs text-fg-muted">참고가</span>}
                      {value.toLocaleString('ko-KR')}골드
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </figure>
  )
}
