import { getRouteApi } from '@tanstack/react-router'
import { useAccountSession } from '#entities/account'
import { AccountGate } from '#features/discord-login'
import { GuestAdventureSearch } from './GuestAdventureSearch'
import { type ManagementSelection, OwnedAdventureWorkspace } from './OwnedAdventureWorkspace'

const route = getRouteApi('/adventures/')

export function AdventureLandingPage(): React.JSX.Element {
  const { account, status } = useAccountSession()
  const { adventureId, adventureName, publicAdventureId, panel, season } = route.useSearch()
  const navigate = route.useNavigate()
  const requiresLogin = adventureId !== undefined || panel !== undefined || season !== undefined

  function search(name: string): void {
    navigate({ search: { adventureName: name } })
  }

  const publicLink = publicAdventureId !== undefined && adventureName !== undefined
  if (status === 'ready' && !requiresLogin && (account === null || publicLink)) {
    return (
      <GuestAdventureSearch
        adventureName={adventureName}
        publicAdventureId={publicAdventureId}
        showSearch={account === null}
        onAdventureOpen={search}
      />
    )
  }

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
