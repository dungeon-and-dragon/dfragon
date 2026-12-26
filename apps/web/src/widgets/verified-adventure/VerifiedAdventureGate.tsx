import { Tabs } from '@dfragon/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useSearch } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { z } from 'zod'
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
import { PublicAdventureSearch } from './PublicAdventureSearch'

// 이름이 없으면(undefined) 저장값을 복원하고, 잘못된 값(null)은 무시한다. 빈 문자열만 저장값을 지운다.
const adventureNameSchema = z
  .union([z.literal(''), z.string().trim().min(1), z.number().transform(String)])
  .nullish()
  .catch(null)

export type VerifiedAdventure = {
  adventureId: string
  adventureName: string
  characters: AdventureCharacter[] | undefined
  preserveRosterOrder?: boolean
  tabs?: ReactNode
  rosterMessage?: ReactNode
  owner?: { accountId: string; onError: (error: unknown) => void }
}

type GateProps = {
  tabsInContent?: boolean
  raiseSearch?: boolean
  children: (adventure: VerifiedAdventure) => ReactNode
}

export function VerifiedAdventureGate(props: GateProps): React.JSX.Element {
  const { status, account } = useAccountSession()
  const name = useSearch({ strict: false, select: (search) => search.adventureName })
  if (status === 'ready' && account === null) {
    const adventureName = adventureNameSchema.parse(name)

    return (
      <PublicAdventureSearch adventureName={adventureName} raiseSearch={props.raiseSearch}>
        {props.children}
      </PublicAdventureSearch>
    )
  }

  if (account !== null && name !== undefined) {
    return <Navigate to="." search={withoutAdventureName} replace />
  }

  return (
    <AccountGate>
      {(account) => <AdventureSelection accountId={account.id} {...props} />}
    </AccountGate>
  )
}

function withoutAdventureName(search: Record<string, unknown>) {
  return { ...search, adventureName: undefined }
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

function AdventureSelection({
  accountId,
  tabsInContent,
  children
}: GateProps & { accountId: string }) {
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

  const tabs = verified.length > 1 && (
    <Tabs.Root value={active.adventureId} onValueChange={setSelectedId}>
      <Tabs.List aria-label="모험단 선택">
        {verified.map(({ adventureId, adventureName }) => (
          <Tabs.Tab key={adventureId} value={adventureId}>
            {adventureName}
          </Tabs.Tab>
        ))}
      </Tabs.List>
    </Tabs.Root>
  )

  return (
    <>
      {!tabsInContent && tabs}
      <AdventureRoster
        accountId={accountId}
        adventureId={active.adventureId}
        adventureName={active.adventureName}
        tabs={tabsInContent ? tabs : null}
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
  adventureName,
  tabs,
  checking,
  onError,
  children
}: GateProps & {
  accountId: string
  adventureId: string
  adventureName: string
  tabs: ReactNode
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

  const characters = !checking && fetchStatus === 'idle' ? data?.characters : undefined

  function handleAccessError(error: unknown): void {
    onError(adventureId, error)
  }

  const owner = { accountId, onError: handleAccessError }

  if (error !== null || characters?.length === 0) {
    const rosterMessage =
      error !== null ? (
        <StateMessage kind="error">모험단 캐릭터를 받지 못했습니다.</StateMessage>
      ) : (
        <StateMessage kind="empty">모험단을 찾지 못했습니다.</StateMessage>
      )

    if (!tabs) {
      return rosterMessage
    }

    return children({
      adventureId,
      adventureName,
      characters: undefined,
      tabs,
      rosterMessage,
      owner
    })
  }

  return children({
    adventureId,
    adventureName,
    characters,
    tabs,
    owner
  })
}
