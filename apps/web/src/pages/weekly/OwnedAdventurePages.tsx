import { getRouteApi } from '@tanstack/react-router'
import { AdventureEquipmentScreen } from './AdventureEquipmentScreen'
import { AdventureTimelineScreen } from './AdventureTimelineScreen'
import { WeeklyScreen } from './WeeklyScreen'
import { useOwnedAdventureAccess } from './api/adventure-access'
import type { EquipmentSearch } from './equipment-search'
import type { TimelineSearch } from './timeline-search'

const weekly = getRouteApi('/adventures/owned/$adventureId/')
const equipment = getRouteApi('/adventures/owned/$adventureId/equipment')
const timeline = getRouteApi('/adventures/owned/$adventureId/timeline')

export function OwnedWeeklyPage(): React.JSX.Element {
  const { season } = weekly.useSearch()
  const navigate = weekly.useNavigate()
  const access = useOwnedAdventureAccess()

  async function changeSeason(next: number): Promise<void> {
    await navigate({ search: { season: next }, resetScroll: false })
  }

  return (
    <WeeklyScreen
      adventureName={access?.adventureName ?? ''}
      season={season}
      onSeasonChange={changeSeason}
    />
  )
}

export function OwnedEquipmentPage(): React.JSX.Element {
  const search = equipment.useSearch()
  const navigate = equipment.useNavigate()
  const access = useOwnedAdventureAccess()

  async function changeSearch(next: EquipmentSearch): Promise<void> {
    await navigate({ search: next, resetScroll: false })
  }

  return (
    <AdventureEquipmentScreen
      adventureName={access?.adventureName ?? ''}
      search={search}
      onSearchChange={changeSearch}
    />
  )
}

export function OwnedTimelinePage(): React.JSX.Element {
  const search = timeline.useSearch()
  const navigate = timeline.useNavigate()
  const access = useOwnedAdventureAccess()

  async function changeSearch(next: TimelineSearch): Promise<void> {
    await navigate({ search: next, resetScroll: false })
  }

  return (
    <AdventureTimelineScreen
      adventureName={access?.adventureName ?? ''}
      search={search}
      onSearchChange={changeSearch}
    />
  )
}
