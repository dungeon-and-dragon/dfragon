import { Tabs } from '@dfragon/ui'
import { getRouteApi } from '@tanstack/react-router'
import { ClearDetailScreen } from '#pages/clears/ClearDetailScreen'
import type { NightmareTab } from '#pages/clears/clear-search'
import { useOpenClearContent } from '#pages/clears/hooks/useOpenClearContent'
import { NightmareRankingScreen } from './NightmareRankingScreen'

const route = getRouteApi('/clears/closed/nightmare')
const ASTAROTH = 'astaroth'

export function NightmareClosedPage(): React.JSX.Element {
  const { tab = 1, week } = route.useSearch()
  const navigate = route.useNavigate()
  const openContent = useOpenClearContent(ASTAROTH)

  async function selectTab(nextTab: NightmareTab): Promise<void> {
    const tab = nextTab === 2 ? nextTab : undefined

    await navigate({ search: { tab, week }, resetScroll: false })
  }

  async function selectWeek(weekStart: string): Promise<void> {
    const currentTab = tab === 2 ? tab : undefined

    await navigate({
      search: { tab: currentTab, week: weekStart },
      resetScroll: false
    })
  }

  return (
    <NightmareClosedScreen
      tab={tab}
      week={week}
      onTabSelect={selectTab}
      onWeekSelect={selectWeek}
      onContentOpen={openContent}
    />
  )
}

export function NightmareClosedScreen({
  tab,
  week,
  onTabSelect,
  onWeekSelect,
  onContentOpen
}: Readonly<{
  tab: NightmareTab
  week: string | undefined
  onTabSelect: (tab: NightmareTab) => void
  onWeekSelect: (weekStart: string) => void
  onContentOpen: (content: string, week: string) => void
}>): React.JSX.Element {
  function selectTab(value: unknown): void {
    if (value === 1 || value === 2) {
      onTabSelect(value)
    }
  }

  return (
    <Tabs.Root value={tab} onValueChange={selectTab} className="flex flex-col">
      <div className="section">
        <Tabs.List aria-label="각인된 악몽">
          <Tabs.Tab value={1}>1차</Tabs.Tab>
          <Tabs.Tab value={2}>2차</Tabs.Tab>
        </Tabs.List>
      </div>
      <Tabs.Panel value={1} className="focus-ring-inset">
        <NightmareRankingScreen week={week} onWeekSelect={onWeekSelect} />
      </Tabs.Panel>
      <Tabs.Panel value={2} className="focus-ring-inset">
        <ClearDetailScreen
          contentKey={ASTAROTH}
          stage={undefined}
          week={week}
          onStageSelect={undefined}
          onWeekSelect={onWeekSelect}
          onContentOpen={onContentOpen}
        />
      </Tabs.Panel>
    </Tabs.Root>
  )
}
