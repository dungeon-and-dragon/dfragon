import { useQuery } from '@tanstack/react-query'
import { Navigate, useNavigate } from '@tanstack/react-router'
import { useAccountSession, useOwnedAdventures } from '#entities/account'
import {
  type AdventureAffiliation,
  isSearchableAdventureName,
  publicAdventureByNameKey,
  requestPublicAdventureByName
} from '#entities/adventure-guild'
import { useRecordAdventureSearch } from '#features/adventure-search'
import { ListBox } from '#shared/ui/ListBox'
import { StateMessage } from '#shared/ui/StateMessage'
import { PublicAdventureRosterDialog } from '#widgets/character-table'

const LOADING_MESSAGE = '모험단을 찾는 중입니다.'

export function AdventureSearchResult({
  adventureName
}: {
  adventureName: string
}): React.JSX.Element {
  const valid = isSearchableAdventureName(adventureName)
  const result = useQuery({
    queryKey: publicAdventureByNameKey(adventureName),
    queryFn: ({ signal }) => requestPublicAdventureByName(adventureName, signal),
    enabled: valid,
    staleTime: 0,
    gcTime: 0
  })
  const { account, status } = useAccountSession()
  useRecordAdventureSearch(
    adventureName,
    valid && result.fetchStatus === 'idle' ? result.status : 'pending'
  )

  if (!valid) {
    return (
      <AdventureSearchState
        name={adventureName}
        kind="empty"
        message="검색할 수 없는 이름입니다."
      />
    )
  }

  if (result.fetchStatus !== 'idle' || result.isPending) {
    return <AdventureSearchState name={adventureName} kind="pending" message={LOADING_MESSAGE} />
  }

  if (result.isError) {
    return <AdventureSearchState name={adventureName} kind="error" message={result.error.message} />
  }

  if (status === 'loading') {
    return <AdventureSearchState name={adventureName} kind="pending" message={LOADING_MESSAGE} />
  }

  if (account !== null) {
    return (
      <OwnedAdventureSearchDestination
        key={account.id}
        accountId={account.id}
        adventure={result.data}
      />
    )
  }

  return <PublicAdventureSearchDestination adventure={result.data} />
}

function OwnedAdventureSearchDestination({
  accountId,
  adventure
}: {
  accountId: string
  adventure: AdventureAffiliation
}): React.JSX.Element {
  const list = useOwnedAdventures(accountId)

  if (list.status === 'loading') {
    return (
      <AdventureSearchState
        name={adventure.adventureName}
        kind="pending"
        message={LOADING_MESSAGE}
      />
    )
  }

  if (
    list.status === 'ready' &&
    list.adventures.some(({ adventureId }) => adventureId === adventure.adventureId)
  ) {
    return <Navigate to="/adventures" search={{ adventureId: adventure.adventureId }} replace />
  }

  return <PublicAdventureSearchDestination adventure={adventure} />
}

function PublicAdventureSearchDestination({
  adventure
}: {
  adventure: AdventureAffiliation
}): React.JSX.Element {
  const navigate = useNavigate()

  async function close(): Promise<void> {
    await navigate({
      to: '/',
      search: {},
      state: { adventureDraft: adventure.adventureName },
      replace: true
    })
  }

  if (adventure.hasVisibleCharacters) {
    return <PublicAdventureRosterDialog adventure={adventure} close={close} />
  }

  return (
    <AdventureSearchState
      name={adventure.adventureName}
      kind="empty"
      message="공개 캐릭터가 없습니다."
    />
  )
}

function AdventureSearchState({
  name,
  kind,
  message
}: {
  name: string
  kind: 'empty' | 'error' | 'pending'
  message: string
}): React.JSX.Element {
  return (
    <div className="site-panel">
      <ListBox name={name}>
        <StateMessage kind={kind}>{message}</StateMessage>
      </ListBox>
    </div>
  )
}
