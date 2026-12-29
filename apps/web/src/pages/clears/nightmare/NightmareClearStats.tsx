import { formatNumber } from '@dfragon/lib/number-format'
import {
  type ClearContent,
  type ClearContentStats,
  type ClearWeek,
  shareText
} from '#entities/ranking'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { TitleStat } from '#shared/ui/TitleBox'
import { useClearContentStats, useClearStats } from '#pages/clears/api/useClearStats'
import { DetailStats } from '#pages/clears/ClearDetailScreen'
import { weekNumberText } from '#pages/clears/clear-detail'
import { closedWeekOf } from '#pages/clears/clear-overview'
import { ClearStatsSkeleton } from '#pages/clears/components/ClearSkeleton'
import { clearClasses } from '#pages/clears/components/clear-classes'
import { ClearWeekWheel } from '#pages/clears/components/ClearWeekWheel'

const NIGHTMARE_CONTENT_ID = 'engraved-nightmare-1'

// 같은 화면의 모험단 기준 클리어 횟수 차트와 값이 맞도록 그 분포의 모험단을 모두 더한다.
function clearedAdventuresOf({ adventures }: ClearContentStats): number {
  return adventures.reduce((sum, size) => sum + size.adventures, 0)
}

export function NightmareClearStats({
  week: weekStart,
  onWeekSelect
}: Readonly<{
  week: string | undefined
  onWeekSelect: (weekStart: string) => void
}>): React.JSX.Element | null {
  const result = useClearStats()

  switch (result.status) {
    case 'loading':
      return <ClearStatsSkeleton />
    case 'error':
      return (
        <p role="alert" className={clearClasses.state}>
          {result.message}
        </p>
      )
    case 'success': {
      const content = result.value.contents.find(({ id }) => id === NIGHTMARE_CONTENT_ID)
      if (content === undefined) {
        return null
      }

      const lastWeek = closedWeekOf(content)
      if (lastWeek === undefined) {
        return null
      }

      const weeks = content.weeks.filter(({ weekStart }) => weekStart <= lastWeek.weekStart)
      const week = weeks.find((entry) => entry.weekStart === weekStart) ?? lastWeek

      return (
        <ContentStats content={content} week={week} weeks={weeks} onWeekSelect={onWeekSelect} />
      )
    }
  }
}

function ContentStats({
  content,
  week,
  weeks,
  onWeekSelect
}: Readonly<{
  content: ClearContent
  week: ClearWeek
  weeks: readonly ClearWeek[]
  onWeekSelect: (weekStart: string) => void
}>): React.JSX.Element {
  const result = useClearContentStats(content.id, week.weekStart)
  const clearedAdventures =
    result.status === 'success' ? formatNumber(clearedAdventuresOf(result.value)) : MISSING_VALUE

  function weekLabelOf(weekStart: string): string {
    return weekNumberText(weekStart, content.releasedAt)
  }

  return (
    <>
      <section
        aria-label="클리어 요약"
        className="section flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4"
      >
        <TitleStat label="클리어 캐릭터" value={formatNumber(week.cleared)} />
        <TitleStat label="클리어 모험단" value={clearedAdventures} />
        <TitleStat label="클리어 비율" value={shareText(week.cleared, week.population)} />
        {week.minFame !== null && (
          <TitleStat
            label="기준 명성"
            numeric={false}
            value={
              <span className="text-game-fame">
                <span className="num">{formatNumber(week.minFame)}</span>
                {' 이상'}
              </span>
            }
          />
        )}
        <TitleStat label="캐릭터 수" value={formatNumber(week.population)} />
        <ClearWeekWheel
          weeks={weeks}
          selected={week}
          labelOf={weekLabelOf}
          onSelect={onWeekSelect}
        />
      </section>
      {result.status === 'loading' && <ClearStatsSkeleton />}
      {result.status === 'error' && (
        <p role="alert" className={clearClasses.state}>
          {result.message}
        </p>
      )}
      {result.status === 'success' && (
        <DetailStats stats={result.value} content={content} week={week} showsScoreBands={false} />
      )}
    </>
  )
}
