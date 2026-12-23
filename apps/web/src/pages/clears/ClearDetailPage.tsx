import { getRouteApi } from '@tanstack/react-router'
import { ClearDetailScreen } from './ClearDetailScreen'
import { useOpenClearContent } from './hooks/useOpenClearContent'

const route = getRouteApi('/clears/$content')

export function ClearDetailPage(): React.JSX.Element {
  const { content } = route.useParams()
  const { stage, week } = route.useSearch()
  const navigate = route.useNavigate()
  const openContent = useOpenClearContent(content)

  async function selectStage(nextStage: string): Promise<void> {
    await navigate({ search: { stage: nextStage, week }, resetScroll: false })
  }

  async function selectWeek(weekStart: string, selectedStage: string | undefined): Promise<void> {
    await navigate({ search: { stage: selectedStage, week: weekStart }, resetScroll: false })
  }

  return (
    <ClearDetailScreen
      contentKey={content}
      stage={stage}
      week={week}
      onStageSelect={selectStage}
      onWeekSelect={selectWeek}
      onContentOpen={openContent}
    />
  )
}
