import type { BoxStats } from '#shared/ui/chart/chart-geometry'
import type { TooltipRow } from '#shared/ui/chart/plot-layout'
import { ScatterChart, type ScatterPoint } from '#shared/ui/chart/ScatterChart'
import { growSprite } from '#widgets/ranking-filter'
import {
  EFFICIENCY_UNIT,
  type GrowMedians,
  type GrowScores,
  rankingJobGrowOf
} from './ranking-rows'
import { GrowBoxChart } from './GrowBoxChart'
import { ScoreNoticeLine } from './ScoreNotice'

const integer = new Intl.NumberFormat('ko-KR')
const tenThousands = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })

function formatInteger(value: number): string {
  return integer.format(Math.round(value))
}

function formatTenThousands(value: number): string {
  return `${tenThousands.format(value / EFFICIENCY_UNIT)}만`
}

function formatTop({ max }: BoxStats): string {
  return formatTenThousands(max)
}

function formatMedian({ median }: BoxStats): string {
  return formatInteger(median)
}

const ACTION_POINT_HEAD = { name: '전직', plot: '액션 포인트', value: '1위' }
const EFFICIENCY_HEAD = { name: '전직', plot: '장비 점수 1만당 액션 포인트', value: '중앙값' }

export function ActionPointChart({ grows }: { grows: readonly GrowScores[] }): React.JSX.Element {
  return (
    <GrowBoxChart
      name="전직별 액션 포인트"
      head={ACTION_POINT_HEAD}
      grows={grows}
      headlineOf={formatTop}
      formatTick={formatTenThousands}
      formatValue={formatInteger}
    />
  )
}

export function EfficiencyChart({
  grows
}: {
  grows: readonly GrowScores[]
}): React.JSX.Element | null {
  if (grows.length === 0) {
    return null
  }

  return (
    <GrowBoxChart
      name="장비 점수 1만당 액션 포인트"
      notice={<ScoreNoticeLine />}
      head={EFFICIENCY_HEAD}
      grows={grows}
      headlineOf={formatMedian}
      formatTick={formatInteger}
      formatValue={formatInteger}
    />
  )
}

const SCATTER_NAME = '전직별 장비 점수와 액션 포인트'
const SCATTER_COLOR = 'var(--color-chart-7)'
// 600px 미만에서는 초상화 점이 서로 겹치지 않을 만큼 넓혀 그리고 가로로 넘긴다.
const NARROW_SCATTER_CLASS = 'max-sm:min-w-[720px]'

function pointOf({
  key,
  jobId,
  jobGrowId,
  name,
  equipmentScore,
  actionPoint
}: GrowMedians): ScatterPoint {
  const found = rankingJobGrowOf({ jobId, jobGrowId })
  const image = found !== undefined ? growSprite(found.job, found.grow) : undefined

  return { key, name, x: equipmentScore, y: actionPoint, image }
}

// 1만당 값은 아래 상자그림과 같게 캐릭터마다 낸 값의 중앙값이고, 두 중앙값을 나눈 값이 아니다.
function scatterRowsOf(
  { key, x, y }: ScatterPoint,
  efficiencies: ReadonlyMap<string, number>
): TooltipRow[] {
  const equipmentScore = formatInteger(x)
  const actionPoint = formatInteger(y)
  const efficiency = formatInteger(efficiencies.get(key) ?? 0)

  return [
    { key: `${key}/x`, name: '장비 점수 중앙값', color: SCATTER_COLOR, value: equipmentScore },
    { key: `${key}/y`, name: '액션 포인트 중앙값', color: SCATTER_COLOR, value: actionPoint },
    { key: `${key}/ratio`, name: '장비 점수 1만당', color: 'transparent', value: efficiency }
  ]
}

export function GrowScatterChart({
  grows,
  referenceSlope
}: {
  grows: readonly GrowMedians[]
  referenceSlope: number | null
}): React.JSX.Element | null {
  if (grows.length === 0) {
    return null
  }

  const efficiencies = new Map(grows.map(({ key, efficiency }) => [key, efficiency]))

  function rowsOf(point: ScatterPoint): TooltipRow[] {
    return scatterRowsOf(point, efficiencies)
  }

  return (
    <section aria-label={SCATTER_NAME} className="section flex min-w-0 flex-col">
      <div className="section-title flex-wrap gap-x-3">
        <h2>{SCATTER_NAME}</h2>
        <ScoreNoticeLine />
      </div>
      <div className="max-sm:overflow-x-auto">
        <div className={`flex flex-col ${NARROW_SCATTER_CLASS}`}>
          <ScatterChart
            label={SCATTER_NAME}
            points={grows.map(pointOf)}
            color={SCATTER_COLOR}
            xName="장비 점수 중앙값"
            yName="액션 포인트 중앙값"
            referenceSlope={referenceSlope ?? undefined}
            formatXTick={formatTenThousands}
            formatYTick={formatTenThousands}
            tooltipRowsOf={rowsOf}
          />
        </div>
      </div>
    </section>
  )
}
