import { Link, Outlet, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import {
  AccountRequestError,
  type OwnedAdventure,
  useAccountSession,
  useOwnedAdventures
} from '#entities/account'
import { AccountGate } from '#features/discord-login'
import { StateMessage } from '#shared/ui/StateMessage'
import { OwnedAdventureQueries } from './OwnedAdventureQueries'
import { OwnedAdventureAccess } from './api/adventure-access'

const route = getRouteApi('/adventures/owned/$adventureId')

export function OwnedAdventureDetailPage(): React.JSX.Element {
  const { adventureId } = route.useParams()

  return (
    <AccountGate>
      {(account) => (
        <CheckedAdventure key={adventureId} accountId={account.id} adventureId={adventureId} />
      )}
    </AccountGate>
  )
}

function CheckedAdventure({
  accountId,
  adventureId
}: {
  accountId: string
  adventureId: string
}): React.JSX.Element {
  const list = useOwnedAdventures(accountId)
  if (list.status === 'loading') {
    return <StateMessage kind="pending">모험단 확인 중</StateMessage>
  }

  if (list.status === 'error') {
    return <StateMessage kind="error">{list.message}</StateMessage>
  }

  const adventure = list.adventures.find((candidate) => candidate.adventureId === adventureId)
  if (adventure === undefined) {
    return <AdventureAccessError adventureId={adventureId} reverify={false} />
  }

  return <OwnedAdventureDetail accountId={accountId} adventure={adventure} />
}

function OwnedAdventureDetail({
  accountId,
  adventure
}: {
  accountId: string
  adventure: OwnedAdventure
}): React.JSX.Element {
  const [failure, setFailure] = useState<string | null>(null)
  const { handleError } = useAccountSession()
  const { adventureId } = adventure

  function onError(error: unknown): void {
    handleError(error)
    if (
      error instanceof AccountRequestError &&
      (error.code === 'OWNED_ADVENTURE_NOT_FOUND' ||
        error.code === 'ADVENTURE_REVERIFICATION_REQUIRED')
    ) {
      setFailure(error.code)
    }
  }

  if (adventure.needsVerification || failure !== null) {
    return (
      <AdventureAccessError
        adventureId={adventureId}
        reverify={adventure.needsVerification || failure === 'ADVENTURE_REVERIFICATION_REQUIRED'}
      />
    )
  }

  return (
    <OwnedAdventureQueries>
      <OwnedAdventureAccess
        value={{ accountId, adventureId, adventureName: adventure.adventureName, onError }}
      >
        <Outlet />
      </OwnedAdventureAccess>
    </OwnedAdventureQueries>
  )
}

function AdventureAccessError({
  adventureId,
  reverify
}: {
  adventureId: string
  reverify: boolean
}): React.JSX.Element {
  return (
    <section className="site-panel flex flex-col items-center">
      <StateMessage kind="error">
        {reverify
          ? '이 모험단을 다시 인증해 주세요.'
          : '관리 권한이 있는 모험단을 찾지 못했습니다.'}
      </StateMessage>
      <div className="mb-4">
        {reverify ? (
          <Link
            className="btn btn-primary btn-sm"
            to="/account/adventure-verification"
            search={{ adventureId }}
          >
            재인증
          </Link>
        ) : (
          <Link
            className="btn btn-secondary btn-sm"
            to="/adventures"
            search={{ adventureId: 'all' }}
          >
            내 모험단
          </Link>
        )}
      </div>
    </section>
  )
}
