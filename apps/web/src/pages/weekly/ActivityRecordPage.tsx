import { Button, Tabs } from '@dfragon/ui'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { StateMessage } from '#shared/ui/StateMessage'
import { type VerifiedAdventure, VerifiedAdventureGate } from '#widgets/verified-adventure'
import { ActivityHeatmapView } from './ActivityHeatmap'
import { AdventureDashboardView } from './AdventureDashboard'
import { AdventureEquipmentContent } from './AdventureEquipmentScreen'
import { AdventureTabsForm } from './AdventureTabsForm'
import { AdventureTimelineContent } from './AdventureTimelineScreen'
import { OwnedAdventureQueries } from './OwnedAdventureQueries'
import { SeasonClearsView } from './SeasonClears'
import { OwnedAdventureAccess } from './api/adventure-access'
import { type AdventureActivityResult, useAdventureActivity } from './api/useAdventureActivity'
import { usePublicAdventureActivity } from './api/usePublicAdventureActivity'
import type { EquipmentSearch } from './equipment-search'
import { adventureTabsHeight } from './sticky-head'
import type { TimelineSearch } from './timeline-search'
import { useObservedHeight } from './use-observed-height'
import { parseWeeklySearch } from './weekly-search'

function ActivitySeason({
  adventureName,
  season,
  result,
  owned = false
}: {
  adventureName: string
  season: number | undefined
  result: AdventureActivityResult
  owned?: boolean
}): React.JSX.Element {
  const navigate = useNavigate()
  const activity = result.status === 'success' && !result.previous ? result.value : undefined

  function changeSeason(next: number): void {
    navigate({ to: '.', search: (previous) => ({ ...previous, season: next }), resetScroll: false })
  }

  function openLatestSeason(): void {
    navigate({
      to: '.',
      search: (previous) => ({ ...previous, season: undefined }),
      resetScroll: false,
      replace: true
    })
  }

  const canOpenLatest = result.status === 'error' && result.invalidSeason && season !== undefined

  return (
    <>
      <div className="section">
        <AdventureDashboardView
          adventureName={adventureName}
          season={season}
          onSeasonChange={changeSeason}
          result={result}
        />
        {result.status === 'error' && (
          <div className="flex justify-center gap-2 pb-4">
            <Button size="sm" onClick={result.retry}>
              다시 시도
            </Button>
            {canOpenLatest && (
              <Button size="sm" onClick={openLatestSeason}>
                최신 시즌
              </Button>
            )}
          </div>
        )}
      </div>
      <ActivityHeatmapView
        adventureName={owned ? adventureName : undefined}
        season={season}
        result={result}
      />
      <SeasonClearsView key={season} activity={activity} />
    </>
  )
}

function OwnedActivitySeason({
  adventureName,
  season
}: {
  adventureName: string
  season: number | undefined
}): React.JSX.Element {
  const result = useAdventureActivity(adventureName, season)

  return <ActivitySeason adventureName={adventureName} season={season} result={result} owned />
}

function PublicActivitySeason({
  adventureId,
  adventureName,
  season
}: {
  adventureId: string
  adventureName: string
  season: number | undefined
}): React.JSX.Element {
  const result = usePublicAdventureActivity(adventureId, season)

  return <ActivitySeason adventureName={adventureName} season={season} result={result} />
}

function OwnedActivityRecord({
  adventureName,
  season,
  rosterStatus
}: {
  adventureName: string
  season: number | undefined
  rosterStatus: ReactNode
}): React.JSX.Element {
  const [tab, setTab] = useState('activity')
  const [equipmentSearch, setEquipmentSearch] = useState<EquipmentSearch>({})
  const [timelineSearch, setTimelineSearch] = useState<TimelineSearch>({})
  const [observeTabs, tabsHeight] = useObservedHeight()

  if (rosterStatus != null) {
    return <>{rosterStatus}</>
  }

  return (
    <Tabs.Root
      value={tab}
      onValueChange={setTab}
      className="min-w-0"
      style={adventureTabsHeight(tabsHeight)}
    >
      <div
        ref={observeTabs}
        className="section sticky top-(--site-sticky-top,0px) z-sticky flex items-center justify-between bg-canvas py-0"
      >
        <div className="min-w-0 grow px-1">
          <Tabs.List aria-label="활동 기록 탭">
            <Tabs.Tab value="activity">활동</Tabs.Tab>
            <Tabs.Tab value="equipment">장비</Tabs.Tab>
            <Tabs.Tab value="timeline">타임라인</Tabs.Tab>
          </Tabs.List>
        </div>
        <AdventureTabsForm adventureName={adventureName} />
      </div>
      <Tabs.Panel value="activity" className="min-w-0">
        <OwnedActivitySeason adventureName={adventureName} season={season} />
      </Tabs.Panel>
      <Tabs.Panel value="equipment" className="min-w-0">
        <AdventureEquipmentContent
          adventureName={adventureName}
          search={equipmentSearch}
          onSearchChange={setEquipmentSearch}
        />
      </Tabs.Panel>
      <Tabs.Panel value="timeline" className="min-w-0">
        <AdventureTimelineContent
          adventureName={adventureName}
          search={timelineSearch}
          onSearchChange={setTimelineSearch}
        />
      </Tabs.Panel>
    </Tabs.Root>
  )
}

function ActivityRecordResult({
  adventureId,
  adventureName,
  characters,
  owner,
  rosterMessage,
  tabs,
  season
}: VerifiedAdventure & { season: number | undefined }): React.JSX.Element {
  if (owner !== undefined) {
    const rosterStatus =
      characters === undefined
        ? (rosterMessage ?? <StateMessage kind="pending">모험단 조회 중</StateMessage>)
        : null

    return (
      <div className="site-panel">
        {tabs}
        <OwnedAdventureQueries key={`${owner.accountId}:${adventureId}`} retainInactive>
          <OwnedAdventureAccess value={{ ...owner, adventureId, adventureName }}>
            <OwnedActivityRecord
              adventureName={adventureName}
              season={season}
              rosterStatus={rosterStatus}
            />
          </OwnedAdventureAccess>
        </OwnedAdventureQueries>
      </div>
    )
  }

  if (rosterMessage !== undefined || characters === undefined) {
    return <>{rosterMessage}</>
  }

  return (
    <PublicActivitySeason
      key={adventureId}
      adventureId={adventureId}
      adventureName={adventureName}
      season={season}
    />
  )
}

export function ActivityRecordPage(): React.JSX.Element {
  const { season } = useSearch({ strict: false, select: parseWeeklySearch })

  return (
    <VerifiedAdventureGate tabsInContent>
      {(adventure) => <ActivityRecordResult {...adventure} season={season} />}
    </VerifiedAdventureGate>
  )
}
