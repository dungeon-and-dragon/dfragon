import { Tabs } from '@dfragon/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import {
  AccountRequestError,
  type OwnedAdventure,
  accountErrorMessage,
  accountRequest,
  readOwnedAdventures,
  useAccountSession
} from '#entities/account'
import { type AdventureCharacter, adventureCharactersSchema } from '#entities/adventure-guild'
import { AccountGate } from '#features/discord-login'
import { StateMessage } from '#shared/ui/StateMessage'

export type VerifiedAdventure = {
  adventureId: string
  characters: AdventureCharacter[] | undefined
}

type GateProps = { children: (adventure: VerifiedAdventure) => ReactNode }

export function VerifiedAdventureGate({ children }: GateProps): React.JSX.Element {
  return (
    <AccountGate>
      {(account) => <AdventureSelection accountId={account.id}>{children}</AdventureSelection>}
    </AccountGate>
  )
}

function VerificationRequired({ adventureId }: { adventureId?: string }): React.JSX.Element {
  return (
    <section className="site-panel flex flex-col items-center">
      <StateMessage kind="empty">
        {adventureId ? '이 모험단을 다시 인증해 주세요.' : '모험단 인증이 필요합니다.'}
      </StateMessage>
      <Link
        className="btn btn-primary btn-sm mb-4"
        to="/account/adventure-verification"
        search={{ adventureId }}
      >
        {adventureId ? '재인증' : '모험단 인증'}
      </Link>
    </section>
  )
}

function AdventureSelection({ accountId, children }: GateProps & { accountId: string }) {
  const { handleError } = useAccountSession()
  const [selectedId, setSelectedId] = useState<string>()
  const cache = useQueryClient()
  const queryKey = ['verified-adventures', accountId] as const
  const list = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        const { adventures } = await readOwnedAdventures(accountId, signal)

        return adventures
      } catch (error) {
        if (!signal.aborted) {
          handleError(error)
        }

        throw error
      }
    },
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })

  function onRosterError(adventureId: string, error: unknown): void {
    handleError(error)

    if (!(error instanceof AccountRequestError)) {
      return
    }

    const missing = error.code === 'OWNED_ADVENTURE_NOT_FOUND'
    const reverify = error.code === 'ADVENTURE_REVERIFICATION_REQUIRED'

    if (!missing && !reverify) {
      return
    }

    cache.setQueryData<OwnedAdventure[]>(queryKey, (adventures) => {
      if (missing) {
        return adventures?.filter((item) => item.adventureId !== adventureId)
      }

      return adventures?.map((item) =>
        item.adventureId === adventureId ? { ...item, needsVerification: true } : item
      )
    })
  }

  if (list.isPending) {
    return <StateMessage kind="pending">연동한 모험단 확인 중</StateMessage>
  }

  if (list.isError) {
    return <StateMessage kind="error">{accountErrorMessage(list.error)}</StateMessage>
  }

  const verified = list.data.filter((adventure) => !adventure.needsVerification)
  const active = verified.find((adventure) => adventure.adventureId === selectedId) ?? verified[0]

  if (selectedId !== undefined && selectedId !== active?.adventureId) {
    setSelectedId(undefined)
  }

  if (!active) {
    return <VerificationRequired adventureId={list.data[0]?.adventureId} />
  }

  return (
    <>
      {verified.length > 1 && (
        <Tabs.Root value={active.adventureId} onValueChange={setSelectedId}>
          <Tabs.List aria-label="모험단 선택">
            {verified.map(({ adventureId, adventureName, alias }) => (
              <Tabs.Tab key={adventureId} value={adventureId}>
                {alias ?? adventureName}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
      )}
      <AdventureRoster
        accountId={accountId}
        adventureId={active.adventureId}
        checking={list.isFetching}
        onError={onRosterError}
      >
        {children}
      </AdventureRoster>
    </>
  )
}

function AdventureRoster({
  accountId,
  adventureId,
  checking,
  onError,
  children
}: GateProps & {
  accountId: string
  adventureId: string
  checking: boolean
  onError: (adventureId: string, error: unknown) => void
}) {
  const { data, error, fetchStatus } = useQuery({
    queryKey: ['owned-roster', accountId, adventureId],
    queryFn: async ({ signal }) => {
      try {
        return await accountRequest(
          `/account/adventures/${encodeURIComponent(adventureId)}/characters`,
          adventureCharactersSchema,
          { accountId, signal }
        )
      } catch (error) {
        if (!signal.aborted) {
          onError(adventureId, error)
        }

        throw error
      }
    },
    gcTime: 0,
    staleTime: 0,
    enabled: !checking,
    refetchOnWindowFocus: false
  })

  if (error !== null) {
    return <StateMessage kind="error">모험단 캐릭터를 받지 못했습니다.</StateMessage>
  }

  const characters = !checking && fetchStatus === 'idle' ? data?.characters : undefined

  if (characters?.length === 0) {
    return <StateMessage kind="empty">모험단을 찾지 못했습니다.</StateMessage>
  }

  return children({ adventureId, characters })
}
