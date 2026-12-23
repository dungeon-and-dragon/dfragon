import { getRouteApi } from '@tanstack/react-router'
import { AccountGate } from '#features/discord-login'
import { AdventurePreview } from './AdventurePreview'
import { type ManagementSelection, OwnedAdventureWorkspace } from './OwnedAdventureWorkspace'

const route = getRouteApi('/adventures/')

export function AdventureLandingPage(): React.JSX.Element {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  function open(selection: ManagementSelection): void {
    navigate({ search: selection })
  }

  return (
    <AccountGate guest={<AdventurePreview />}>
      {(account) => (
        <OwnedAdventureWorkspace
          accountId={account.id}
          requestedId={search.adventureId}
          panel={search.panel}
          onNavigate={open}
        />
      )}
    </AccountGate>
  )
}
