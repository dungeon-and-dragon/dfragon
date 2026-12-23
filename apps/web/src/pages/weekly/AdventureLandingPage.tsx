import { PlusIcon, StatusChip } from '@dfragon/ui'
import { Link, Navigate, getRouteApi } from '@tanstack/react-router'
import { useOwnedAdventures } from '#entities/account'
import { AccountGate } from '#features/discord-login'
import { StateMessage } from '#shared/ui/StateMessage'
import { AdventurePreview } from './AdventurePreview'

const route = getRouteApi('/adventures/')

export function AdventureLandingPage(): React.JSX.Element {
  const { adventureId } = route.useSearch()

  return (
    <AccountGate guest={<AdventurePreview />}>
      {(account) => <OwnedAdventureLanding accountId={account.id} selectedId={adventureId} />}
    </AccountGate>
  )
}

function OwnedAdventureLanding({
  accountId,
  selectedId
}: {
  accountId: string
  selectedId?: string
}): React.JSX.Element {
  const list = useOwnedAdventures(accountId)
  const selected =
    list.status === 'ready'
      ? list.adventures.find((adventure) => adventure.adventureId === selectedId)
      : undefined

  if (list.status === 'ready' && list.adventures.length === 0) {
    return <Navigate to="/account/adventure-verification" replace />
  }

  return (
    <div className="site-panels">
      <section className="site-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-3">
          <h1 className="screen-title">
            {selected?.alias ?? selected?.adventureName ?? '내 모험단'}
          </h1>
          <Link to="/account/adventure-verification" className="btn btn-secondary btn-sm">
            <PlusIcon aria-hidden="true" className="size-icon-sm" /> 모험단 연동
          </Link>
        </div>
        {list.status === 'loading' && (
          <StateMessage kind="pending">연동한 모험단 확인 중</StateMessage>
        )}
        {list.status === 'error' && <StateMessage kind="error">{list.message}</StateMessage>}
        {list.status === 'ready' && (
          <ul className="m-0 list-none divide-y divide-line p-0">
            {list.adventures.map((adventure) => (
              <li
                key={adventure.adventureId}
                className="flex flex-wrap items-center gap-2 px-4 py-3 md:px-3"
              >
                <Link
                  to="/adventures"
                  search={{ adventureId: adventure.adventureId }}
                  aria-current={adventure.adventureId === selectedId ? 'page' : undefined}
                  className="link font-semibold"
                >
                  {adventure.alias ?? adventure.adventureName}
                </Link>
                {adventure.needsVerification && <StatusChip tone="warning">재인증 필요</StatusChip>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
