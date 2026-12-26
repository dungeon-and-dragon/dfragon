import { Tabs } from '@dfragon/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { useAccountSession } from '#entities/account'
import {
  ActivityHeatmap,
  ActivityHeatmapView,
  AdventureDashboard,
  AdventureDashboardView,
  AdventureEquipmentScreen,
  AdventureTabsForm,
  AdventureTimelineScreen,
  OwnedAdventureAccess,
  SeasonClears,
  SeasonClearsView
} from '#pages/weekly'
import { STORY_ADVENTURE_NAME } from '#pages/weekly/api/adventure.fixture'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { VerifiedAdventureGate } from '#widgets/verified-adventure'
import { boardParameters, boardViewport } from '../board-viewport'
import { ownerHandlers, publicHandlers, seasonActivity } from './activity.fixture'
import { ActivityNavigation } from './ActivityNavigation'
import './activity.css'

const path = '/lab/activity'
const defaultSeason = 11

function PublicActivity({ adventureName }: { adventureName: string }): React.JSX.Element {
  const [season, setSeason] = useState(defaultSeason)
  const activity = seasonActivity(season)
  const result = { status: 'success', value: activity, previous: false } as const

  return (
    <>
      <div className="activity-record-hero section">
        <AdventureDashboardView
          adventureName={adventureName}
          season={season}
          onSeasonChange={setSeason}
          result={result}
        />
      </div>
      <ActivityHeatmapView season={season} result={result} />
      <SeasonClearsView key={season} activity={activity} />
    </>
  )
}

function OwnerActivity({ adventureName }: { adventureName: string }): React.JSX.Element {
  const [season, setSeason] = useState(defaultSeason)
  const [equipmentSearch, setEquipmentSearch] = useState({})
  const [timelineSearch, setTimelineSearch] = useState({})

  return (
    <Tabs.Root defaultValue="activity">
      <div className="section flex items-center justify-between py-0">
        <div className="min-w-0 grow px-1">
          <Tabs.List aria-label="활동 기록 탭">
            <Tabs.Tab value="activity">활동</Tabs.Tab>
            <Tabs.Tab value="equipment">장비</Tabs.Tab>
            <Tabs.Tab value="timeline">타임라인</Tabs.Tab>
          </Tabs.List>
        </div>
        <AdventureTabsForm adventureName={adventureName} />
      </div>
      <Tabs.Panel value="activity">
        <div className="activity-record-hero section">
          <AdventureDashboard
            adventureName={adventureName}
            season={season}
            onSeasonChange={setSeason}
          />
        </div>
        <ActivityHeatmap adventureName={adventureName} season={season} />
        <SeasonClears key={season} adventureName={adventureName} season={season} />
      </Tabs.Panel>
      <Tabs.Panel value="equipment" className="activity-record-owned-panel">
        <AdventureEquipmentScreen
          adventureName={adventureName}
          search={equipmentSearch}
          onSearchChange={setEquipmentSearch}
        />
      </Tabs.Panel>
      <Tabs.Panel value="timeline" className="activity-record-owned-panel">
        <AdventureTimelineScreen
          adventureName={adventureName}
          search={timelineSearch}
          onSearchChange={setTimelineSearch}
        />
      </Tabs.Panel>
    </Tabs.Root>
  )
}

function ActivityResult({
  adventureId,
  adventureName
}: {
  adventureId: string
  adventureName: string
}): React.JSX.Element {
  const { account, handleError } = useAccountSession()
  if (account === null) {
    return <PublicActivity adventureName={adventureName} />
  }

  return (
    <OwnedAdventureAccess
      value={{ accountId: account.id, adventureId, adventureName, onError: handleError }}
    >
      <OwnerActivity adventureName={adventureName} />
    </OwnedAdventureAccess>
  )
}

function ActivityPanel(): React.JSX.Element {
  const { account } = useAccountSession()

  return (
    <div id="activity-record" className={account === null ? undefined : 'site-panel'}>
      <VerifiedAdventureGate tabsInContent>
        {({ adventureId, characters, tabs, rosterMessage }) => (
          <>
            {tabs}
            {rosterMessage}
            {characters?.[0]?.adventureName !== undefined && (
              <ActivityResult
                key={adventureId}
                adventureId={adventureId}
                adventureName={characters[0].adventureName}
              />
            )}
          </>
        )}
      </VerifiedAdventureGate>
    </div>
  )
}

function ActivityRecord({ initialPath }: { initialPath: string }): React.JSX.Element {
  return (
    <div className="activity-record-preview">
      <StorySearchFrame path={initialPath}>
        <ActivityNavigation />
        <ActivityPanel />
      </StorySearchFrame>
    </div>
  )
}

const meta = {
  id: 'boards-activity3004',
  title: 'Boards/활동 기록 #3004',
  tags: ['ui-reusable'],
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: boardViewport(1440)
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const publicSearch = {
  parameters: { msw: publicHandlers },
  render: () => <ActivityRecord initialPath={`${path}?adventureName=${STORY_ADVENTURE_NAME}`} />
} satisfies Story

const owner = {
  parameters: { msw: ownerHandlers },
  render: () => <ActivityRecord initialPath={path} />
} satisfies Story

export const PublicDesktop: Story = { ...publicSearch, name: '공개 검색 결과 PC 확정' }
export const PublicMobile: Story = {
  ...publicSearch,
  name: '공개 검색 결과 모바일 확정',
  globals: boardViewport(390)
}
export const OwnerDesktop: Story = { ...owner, name: '인증한 소유자 PC 확정' }
export const OwnerMobile: Story = {
  ...owner,
  name: '인증한 소유자 모바일 확정',
  globals: boardViewport(390)
}
