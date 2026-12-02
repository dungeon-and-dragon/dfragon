import { ChipGroup, type ChipGroupItem } from '@dfragon/ui'
import { useState } from 'react'
import type { TooltipRow } from '#shared/ui/chart/plot-layout'
import { ScatterChart, type ScatterPoint } from '#shared/ui/chart/ScatterChart'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { growSprite } from '#widgets/ranking-filter'
import { type GrowTop, rankingJobGrowOf, type ScoreKind, trendOf } from './ranking-rows'
import { NoticeLine } from './ScoreNotice'

const integer = new Intl.NumberFormat('ko-KR')
const TEN_THOUSAND = 10_000
const scatterTenThousands = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 })

function formatInteger(value: number): string {
  return integer.format(Math.round(value))
}

// 산점도는 눈금 간격이 5천일 수 있어 소수 한 자리까지 적는다.
function formatScatterTick(value: number): string {
  return `${scatterTenThousands.format(value / TEN_THOUSAND)}만`
}

const SCORE_KIND_CHOICES: readonly ChipGroupItem<ScoreKind>[] = [
  { value: 'equipment', label: '장비' },
  { value: 'buff', label: '버프' }
]

const SCORE_KIND_NAMES: Readonly<Record<ScoreKind, string>> = {
  equipment: '장비 점수',
  buff: '버프 점수'
}

const TOP_SCATTER_COLOR = 'var(--color-chart-7)'
// 600px 미만에서는 초상화 점이 서로 겹치지 않을 만큼 넓혀 그리고 가로로 넘긴다.
const NARROW_SCATTER_CLASS = 'max-sm:min-w-[720px]'

function pointOf({ key, jobId, jobGrowId, name, score, actionPoint }: GrowTop): ScatterPoint {
  const found = rankingJobGrowOf({ jobId, jobGrowId })
  const image = found !== undefined ? growSprite(found.job, found.grow) : undefined

  return { key, name, x: score, y: actionPoint, image }
}

export function GrowTopScatterChart({
  topsByKind
}: {
  topsByKind: Readonly<Record<ScoreKind, readonly GrowTop[]>>
}): React.JSX.Element | null {
  const [kind, setKind] = useState<ScoreKind>('equipment')
  const tops = topsByKind[kind]
  const scoreName = SCORE_KIND_NAMES[kind]
  const name = `전직별 1위 ${scoreName}와 액션 포인트`

  function rowsOf({ key, x, y }: ScatterPoint): TooltipRow[] {
    const score = formatInteger(x)
    const actionPoint = formatInteger(y)
    const trials = tops.find((top) => top.key === key)?.trials.join('') ?? ''

    return [
      { key: `${key}/x`, name: scoreName, color: TOP_SCATTER_COLOR, value: score },
      { key: `${key}/y`, name: '액션 포인트', color: TOP_SCATTER_COLOR, value: actionPoint },
      { key: `${key}/trials`, name: '시련', color: TOP_SCATTER_COLOR, value: trials }
    ]
  }

  if (topsByKind.equipment.length === 0 && topsByKind.buff.length === 0) {
    return null
  }

  return (
    <section aria-label={name} className="section flex min-w-0 flex-col">
      <div className="section-title flex-wrap gap-x-3">
        <h2>{name}</h2>
        <NoticeLine>{`DFragon이 계산한 ${scoreName}라 게임과 다를 수 있습니다`}</NoticeLine>
        <div className="ml-auto">
          <SegmentedChips>
            <ChipGroup
              aria-label="점수 종류"
              items={SCORE_KIND_CHOICES}
              value={kind}
              onValueChange={setKind}
            />
          </SegmentedChips>
        </div>
      </div>
      <div className="max-sm:overflow-x-auto">
        <div className={`flex flex-col ${NARROW_SCATTER_CLASS}`}>
          <ScatterChart
            key={kind}
            label={name}
            points={tops.map(pointOf)}
            color={TOP_SCATTER_COLOR}
            xName={`1위 ${scoreName}`}
            yName="1위 액션 포인트"
            referenceLine={trendOf(tops) ?? undefined}
            formatXTick={formatScatterTick}
            formatYTick={formatScatterTick}
            tooltipRowsOf={rowsOf}
          />
        </div>
      </div>
    </section>
  )
}
