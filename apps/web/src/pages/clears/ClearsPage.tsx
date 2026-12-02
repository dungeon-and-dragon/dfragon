import { getRouteApi } from '@tanstack/react-router'
import { StatsTabs } from '#widgets/stats-tabs'
import { closedPageOf } from './clear-groups'
import { ClearOverviewScreen } from './ClearOverviewScreen'

const route = getRouteApi('/clears/')

export function ClearsPage(): React.JSX.Element {
  const navigate = route.useNavigate()

  // 개요는 최신 마감 주만 보여, 주를 넘기지 않고 상세가 그 컨텐츠의 최신 주를 열게 한다.
  async function openContent(content: string): Promise<void> {
    const closedPage = closedPageOf(content)
    if (closedPage !== undefined) {
      await navigate({ to: closedPage })

      return
    }

    await navigate({ to: '/clears/$content', params: { content }, search: {}, resetScroll: false })
  }

  return (
    <div className="flex flex-col">
      <StatsTabs />
      <ClearOverviewScreen onContentOpen={openContent} />
    </div>
  )
}
