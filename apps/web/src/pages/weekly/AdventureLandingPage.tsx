import { getRouteApi } from '@tanstack/react-router'
import { AccountGate } from '#features/discord-login'
import { type ManagementSelection, OwnedAdventureWorkspace } from './OwnedAdventureWorkspace'

const route = getRouteApi('/adventures/')

export function AdventureLandingPage(): React.JSX.Element {
  return <AccountGate>{(account) => <OwnedAdventureLanding accountId={account.id} />}</AccountGate>
}

function OwnedAdventureLanding({ accountId }: { accountId: string }): React.JSX.Element {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  function open(selection: ManagementSelection): void {
    navigate({ search: selection })
  }

  return (
    <OwnedAdventureWorkspace
      accountId={accountId}
      requestedId={search.adventureId}
      panel={search.panel}
      onNavigate={open}
    />
  )
}
