import { SearchIcon, Tabs } from '@dfragon/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useRouterState, useSearch } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { z } from 'zod'
import {
  AccountRequestError,
  type OwnedAdventure,
  accountErrorMessage,
  accountRequest,
  characterVisibilitySchema,
  readOwnedAdventures,
  useAccountSession
} from '#entities/account'
import { type AdventureCharacter, adventureCharactersSchema } from '#entities/adventure-guild'
import { AccountGate } from '#features/discord-login'
import { StateMessage } from '#shared/ui/StateMessage'
import { PublicAdventureSearch } from './PublicAdventureSearch'

declare module '@tanstack/react-router' {
  interface HistoryState {
    unlinkedTab?: { accountId: string; searchName: string | null | undefined }
    restoredAdventureSearchName?: string
  }
}

const ownedCharactersSchema = adventureCharactersSchema.extend({
  characters: z
    .array(
      adventureCharactersSchema.shape.characters.element.extend({
        visibility: characterVisibilitySchema.optional()
      })
    )
    .transform((rows) => rows.filter((row) => row.visibility !== 'removed')),
  customOrder: z.boolean().default(false)
})

const SEARCH_TAB = 'search'
const UNLINKED_TAB = 'unlinked'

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
  rosterMessage?: ReactNode
  owner?: { accountId: string; onError: (error: unknown) => void }
}

type GateProps = {
  children: (adventure: VerifiedAdventure) => ReactNode
}

export function VerifiedAdventureGate(props: GateProps): React.JSX.Element {
  const { status, account } = useAccountSession()
  const { adventureName: name, searchOpen } = useSearch({
    strict: false,
    select: (search) => {
      const { adventureName } = search
      const searchOpen = 'view' in search && search.view === SEARCH_TAB

      return { adventureName, searchOpen }
    },
    structuralSharing: true
  })

  if (status === 'ready' && account === null) {
    const adventureName = adventureNameSchema.parse(name)

    return (
      <PublicAdventureSearch adventureName={adventureName}>{props.children}</PublicAdventureSearch>
    )
  }

  if (account !== null && !searchOpen && name !== undefined) {
    return <Navigate to="." search={withoutAdventureName} replace />
  }

  return (
    <AccountGate>
      {(account) => (
        <AdventureSelection
          accountId={account.id}
          searchOpen={searchOpen}
          searchName={adventureNameSchema.parse(name)}
          {...props}
        />
      )}
    </AccountGate>
  )
}

function withoutAdventureName(search: Record<string, unknown>) {
  return { ...search, adventureName: undefined }
}

function openEmptySearch(search: Record<string, unknown>) {
  return { ...search, view: SEARCH_TAB, adventureName: undefined }
}

function AdventureSelection({
  accountId,
  searchOpen,
  searchName,
  children
}: GateProps & {
  accountId: string
  searchOpen: boolean
  searchName: string | null | undefined
}) {
  const { handleError } = useAccountSession()
  const navigate = useNavigate()
  const savedTab = useRouterState({ select: ({ location }) => location.state.unlinkedTab })
  const unlinkedTab = savedTab?.accountId === accountId ? savedTab : undefined
  const shouldOpenSearch = useRouterState({
    select: ({ status, location }) =>
      status === 'idle' && !('view' in location.search && location.search.view === SEARCH_TAB)
  })

  const [selectedTab, setSelectedTab] = useState<string>()
  const [lastSearchName, setLastSearchName] = useState<string | null>()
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

  if (searchOpen && searchName !== undefined && searchName !== lastSearchName) {
    setLastSearchName(searchName)
  }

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

  const verified = (list.isSuccess ? list.data : [])
    .filter((adventure) => !adventure.needsVerification)
    .map((adventure) => {
      const tab = `adventure:${adventure.adventureId}`

      return { ...adventure, tab }
    })
  const active = verified.find((adventure) => adventure.tab === selectedTab) ?? verified[0]
  const ownedTab = active?.tab ?? UNLINKED_TAB

  if (list.isSuccess && selectedTab !== undefined && selectedTab !== active?.tab) {
    setSelectedTab(undefined)
  }

  if (list.isSuccess && !active && !searchOpen && shouldOpenSearch) {
    if (unlinkedTab) {
      return (
        <Navigate
          to="/account/adventure-verification"
          search={{ adventureId: list.data[0]?.adventureId }}
          replace
        />
      )
    }

    return <Navigate to="." search={openEmptySearch} replace resetScroll={false} />
  }

  function changeTab(tab: string): void {
    if (tab === SEARCH_TAB) {
      const adventureName = (unlinkedTab ? unlinkedTab.searchName : lastSearchName) ?? undefined

      navigate({
        to: '.',
        search: (previous) => ({
          ...previous,
          view: SEARCH_TAB,
          adventureName
        }),
        state: adventureName !== undefined ? { restoredAdventureSearchName: adventureName } : {},
        resetScroll: false
      })

      return
    }

    setSelectedTab(tab === UNLINKED_TAB ? undefined : tab)

    if (searchOpen) {
      navigate({
        to: '.',
        search: (previous) => ({ ...previous, view: undefined, adventureName: undefined }),
        state: tab === UNLINKED_TAB ? { unlinkedTab: { accountId, searchName } } : {},
        resetScroll: false
      })
    }
  }

  function renderOwned(): ReactNode {
    if (list.isPending) {
      return <StateMessage kind="pending">연동한 모험단 확인 중</StateMessage>
    }

    if (list.isError) {
      return <StateMessage kind="error">{accountErrorMessage(list.error)}</StateMessage>
    }

    if (!active) {
      return null
    }

    return (
      <AdventureRoster
        accountId={accountId}
        adventureId={active.adventureId}
        adventureName={active.adventureName}
        checking={list.isFetching}
        onError={onRosterError}
      >
        {children}
      </AdventureRoster>
    )
  }

  return (
    <Tabs.Root
      className="site-panels min-w-0 gap-0!"
      value={searchOpen ? SEARCH_TAB : ownedTab}
      onValueChange={changeTab}
    >
      <div className="site-panel">
        <Tabs.List aria-label="모험단 선택">
          {verified.length === 0 && <Tabs.Tab value={UNLINKED_TAB}>내 모험단</Tabs.Tab>}
          {verified.map(({ tab, adventureName }) => (
            <Tabs.Tab key={tab} value={tab}>
              {adventureName}
            </Tabs.Tab>
          ))}
          <Tabs.Tab value={SEARCH_TAB}>
            <span className="inline-flex items-center gap-1">
              <SearchIcon aria-hidden="true" className="size-icon-sm" />
              검색
            </span>
          </Tabs.Tab>
        </Tabs.List>
      </div>
      <Tabs.Panel value={ownedTab} className="site-panel min-w-0">
        {!searchOpen && renderOwned()}
      </Tabs.Panel>
      <Tabs.Panel value={SEARCH_TAB} className="min-w-0">
        {searchOpen && (
          <PublicAdventureSearch adventureName={searchName} rememberInBrowser={false}>
            {children}
          </PublicAdventureSearch>
        )}
      </Tabs.Panel>
    </Tabs.Root>
  )
}

function AdventureRoster({
  accountId,
  adventureId,
  adventureName,
  checking,
  onError,
  children
}: {
  accountId: string
  adventureId: string
  adventureName: string
  checking: boolean
  onError: (adventureId: string, error: unknown) => void
  children: GateProps['children']
}) {
  const { data, error, fetchStatus } = useQuery({
    queryKey: ['owned-roster', accountId, adventureId],
    queryFn: async ({ signal }) => {
      try {
        return await accountRequest(
          `/account/adventures/${encodeURIComponent(adventureId)}/characters`,
          ownedCharactersSchema,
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

  if (error !== null) {
    return <StateMessage kind="error">모험단 캐릭터를 받지 못했습니다.</StateMessage>
  }

  if (characters?.length === 0) {
    return <StateMessage kind="empty">모험단을 찾지 못했습니다.</StateMessage>
  }

  return children({
    adventureId,
    adventureName,
    characters,
    preserveRosterOrder: data?.customOrder ?? false,
    owner
  })
}
