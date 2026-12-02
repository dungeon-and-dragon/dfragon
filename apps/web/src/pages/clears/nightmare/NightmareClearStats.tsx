import { type ClearContent, type ClearWeek, shareText } from '#entities/ranking'
import { TitleStat } from '#shared/ui/TitleBox'
import { useClearContentStats, useClearStats } from '#pages/clears/api/useClearStats'
import { DetailStats } from '#pages/clears/ClearDetailScreen'
import { clearContentsOf } from '#pages/clears/clear-groups'
import { closedWeekOf } from '#pages/clears/clear-overview'
import { ClearStatsSkeleton } from '#pages/clears/components/ClearSkeleton'
import { clearClasses } from '#pages/clears/components/clear-classes'

const NIGHTMARE_CONTENT_ID = 'engraved-nightmare-1'

const integer = new Intl.NumberFormat('ko-KR')

export function NightmareClearStats(): React.JSX.Element | null {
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
      const content = clearContentsOf(result.value).find(({ id }) => id === NIGHTMARE_CONTENT_ID)
      if (content === undefined) {
        return null
      }

      // 카드와 같은 주를 써서, 끝난 뒤 수집된 주가 있어도 두 화면의 값이 같다.
      const week = closedWeekOf(content)
      if (week === undefined) {
        return null
      }

      return <ContentStats content={content} week={week} />
    }
  }
}

function ContentStats({
  content,
  week
}: Readonly<{ content: ClearContent; week: ClearWeek }>): React.JSX.Element {
  const result = useClearContentStats(content.id, week.weekStart)

  return (
    <>
      <section
        aria-label="클리어 요약"
        className="section flex flex-wrap gap-x-6 gap-y-2 px-4 py-4"
      >
        <TitleStat label="클리어 캐릭터" value={integer.format(week.cleared)} />
        <TitleStat label="클리어 비율" value={shareText(week.cleared, week.population)} />
        {week.minFame !== null && (
          <TitleStat
            label="기준 명성"
            numeric={false}
            value={
              <span className="text-game-fame">
                <span className="num">{integer.format(week.minFame)}</span>
                {' 이상'}
              </span>
            }
          />
        )}
        <TitleStat label="캐릭터 수" value={integer.format(week.population)} />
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
