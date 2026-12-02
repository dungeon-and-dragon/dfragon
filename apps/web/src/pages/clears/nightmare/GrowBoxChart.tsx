import { Button } from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { type BoxPlotHead, BoxPlotChart, type BoxPlotRow } from '#shared/ui/chart/BoxPlot'
import type { BoxStats } from '#shared/ui/chart/chart-geometry'
import type { GrowScores } from './ranking-rows'

const VISIBLE_GROW_COUNT = 10
const PLOT_COLOR = 'var(--color-chart-7)'
const NAME_WIDTH = 136
// 600px 미만에서는 이름, 값 칸을 빼면 상자그림 폭이 거의 남지 않아, 이 폭으로 그리고 가로로 넘긴다.
const NARROW_CHART_CLASS = 'max-sm:min-w-[600px]'

export function GrowBoxChart({
  name,
  head,
  grows,
  headlineOf,
  formatTick,
  formatValue,
  notice
}: {
  name: string
  head: BoxPlotHead
  grows: readonly GrowScores[]
  headlineOf: (stats: BoxStats) => string
  formatTick: (value: number) => string
  formatValue: (value: number) => string
  notice?: ReactNode
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? grows : grows.slice(0, VISIBLE_GROW_COUNT)
  const domain = grows.map(({ stats }) => stats)

  function rowOf({ key, name: growName, stats }: GrowScores): BoxPlotRow {
    const headline = headlineOf(stats)

    return { key, name: growName, color: PLOT_COLOR, stats, value: headline }
  }

  function expand(): void {
    setExpanded(true)
  }

  return (
    <section aria-label={name} className="section flex min-w-0 flex-col">
      <div className="section-title flex-wrap gap-x-3">
        <h2>{name}</h2>
        {notice}
      </div>
      <div className="max-sm:overflow-x-auto">
        <div className={`flex flex-col ${NARROW_CHART_CLASS}`}>
          <BoxPlotChart
            label={name}
            rows={shown.map(rowOf)}
            domain={domain}
            head={head}
            nameWidth={NAME_WIDTH}
            formatTick={formatTick}
            formatValue={formatValue}
          />
        </div>
      </div>
      {!expanded && grows.length > VISIBLE_GROW_COUNT && (
        <div className="flex justify-end border-t border-line px-4 py-3">
          <Button variant="secondary" onClick={expand}>
            전직 {grows.length}개 모두 보기
          </Button>
        </div>
      )}
    </section>
  )
}
