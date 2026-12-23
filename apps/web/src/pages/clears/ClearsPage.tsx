import { getRouteApi } from '@tanstack/react-router'
import { ClearOverviewScreen } from './ClearOverviewScreen'
import { useOpenClearContent } from './hooks/useOpenClearContent'

const route = getRouteApi('/clears/')

export function ClearsPage(): React.JSX.Element {
  const { week } = route.useSearch()
  const navigate = route.useNavigate()
  const openContent = useOpenClearContent()

  async function selectWeek(weekStart: string): Promise<void> {
    await navigate({ search: { week: weekStart }, resetScroll: false })
  }

  return <ClearOverviewScreen week={week} onWeekSelect={selectWeek} onContentOpen={openContent} />
}
