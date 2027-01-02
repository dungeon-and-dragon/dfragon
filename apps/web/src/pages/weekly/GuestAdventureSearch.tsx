import { useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Button } from '@dfragon/ui'
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type PublicAdventureWeekly,
  isSearchableAdventureName,
  publicAdventureByNameKey,
  requestPublicAdventureByName,
  requestPublicAdventureWeekly
} from '#entities/adventure-guild'
import {
  AdventureNameForm,
  useRecentAdventureStore,
  useRecordAdventureSearch
} from '#features/adventure-search'
import { SearchPanel } from '#shared/ui/SearchPanel'
import { StateMessage } from '#shared/ui/StateMessage'
import { AdventureNotice } from './AdventureNotice'
import { AdventureRosterLabel, AdventureRosterTable } from './AdventureRosterTable'
import { AdventureRefreshButton } from './AdventureTabsForm'
import { rosterClearColumns } from './roster-filter'
import { useAdventureNotice } from './useAdventureNotice'

function weeklyKey(adventureId: string | undefined) {
  return ['public-adventure-weekly', adventureId] as const
}

export function GuestAdventureSearch({
  adventureName = '',
  publicAdventureId,
  showSearch = true,
  onAdventureOpen
}: {
  adventureName?: string
  publicAdventureId?: string
  showSearch?: boolean
  onAdventureOpen: (name: string) => void
}): React.JSX.Element {
  const navigate = useNavigate()
  const valid = isSearchableAdventureName(adventureName)
  const lookup = useQuery({
    queryKey: publicAdventureByNameKey(adventureName),
    queryFn: ({ signal }) => requestPublicAdventureByName(adventureName, signal),
    enabled: valid && publicAdventureId === undefined,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: (query) => query.state.data?.hasVisibleCharacters !== true
  })
  // 개명이 확인돼도 이전 이름을 쓰는 다른 모험단으로 바뀌지 않게 ID로 다시 조회한다.
  const matched = lookup.data?.hasVisibleCharacters ? lookup.data.adventureId : undefined
  const adventureId = publicAdventureId ?? matched
  const queryKey = weeklyKey(adventureId)
  const weekly = useQuery({
    queryKey,
    queryFn:
      valid && adventureId !== undefined
        ? ({ signal }) => requestPublicAdventureWeekly(adventureId, signal)
        : skipToken,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })
  const resolved = weekly.isSuccess && weekly.fetchStatus === 'idle' ? weekly.data : undefined
  useEffect(() => {
    if (resolved && resolved.adventureName !== adventureName) {
      navigate({
        to: '/adventures',
        search: { publicAdventureId: resolved.adventureId, adventureName: resolved.adventureName },
        replace: true,
        resetScroll: false
      })
    }
  }, [adventureName, navigate, resolved])
  const result = adventureId === undefined ? lookup : weekly
  useRecordAdventureSearch(
    resolved?.adventureName ?? adventureName,
    valid && result.fetchStatus === 'idle' ? result.status : 'pending',
    showSearch
  )

  async function retry(): Promise<void> {
    const response = await result.refetch()
    if (showSearch && response.isSuccess && response.data.adventureName === adventureName) {
      useRecentAdventureStore.getState().addRecentAdventure(adventureName)
    }
  }

  async function search(name: string): Promise<void> {
    if (name === adventureName) {
      await retry()
    } else {
      onAdventureOpen(name)
    }
  }

  function renderResult(): React.JSX.Element | undefined {
    if (adventureName === '') {
      return undefined
    }

    if (!valid) {
      return <StateMessage kind="empty">검색할 수 없는 이름입니다.</StateMessage>
    }

    if (result.isPending || (result.isError && result.isFetching)) {
      return <StateMessage kind="pending">모험단 조회 중</StateMessage>
    }

    if (result.isError) {
      return (
        <div className="flex flex-col items-center pb-4">
          <StateMessage kind="error">{result.error.message}</StateMessage>
          <Button size="sm" variant="secondary" onClick={retry}>
            다시 시도
          </Button>
        </div>
      )
    }

    if (!weekly.data || weekly.data.characters.length === 0) {
      return <StateMessage kind="empty">공개 캐릭터가 없습니다.</StateMessage>
    }

    return (
      <GuestAdventureRoster
        key={weekly.data.adventureId}
        queryKey={queryKey}
        weekly={weekly.data}
        checkingVisibility={weekly.fetchStatus !== 'idle'}
      />
    )
  }

  const content = renderResult()
  const panel = content && <div className="site-panel">{content}</div>

  if (!showSearch) {
    return <>{panel}</>
  }

  return (
    <SearchPanel showLogo results={panel}>
      <AdventureNameForm key={adventureName} initialName={adventureName} onAdventureOpen={search} />
    </SearchPanel>
  )
}

function GuestAdventureRoster({
  weekly,
  queryKey,
  checkingVisibility
}: {
  weekly: PublicAdventureWeekly
  queryKey: ReturnType<typeof weeklyKey>
  checkingVisibility: boolean
}): React.JSX.Element {
  const client = useQueryClient()
  const { notice, showRefreshNotice } = useAdventureNotice()
  const { adventureId, adventureName, characters, clearNames } = weekly
  const rows = characters.map((character) => ({ ...character, adventureId, adventureName }))

  async function onComplete(signal: AbortSignal): Promise<number | undefined> {
    const filters = { queryKey, exact: true }
    await client.cancelQueries(filters)
    signal.throwIfAborted()
    await client.invalidateQueries(filters, { throwOnError: true })
    const updated = client.getQueryState<PublicAdventureWeekly>(queryKey)

    if (updated?.isInvalidated === false && updated.data?.adventureId === adventureId) {
      return updated.data.characters.length
    }

    return undefined
  }

  return (
    <>
      <header className="flex min-h-(--height-row) items-center justify-between gap-2 border-b border-line px-3 py-1">
        <h1 className="flex min-w-0 items-center text-sm font-semibold text-fg">
          <AdventureRosterLabel name={adventureName} />
        </h1>
        <AdventureRefreshButton
          targets={[{ adventureId, onComplete }]}
          unavailable={checkingVisibility}
          onRefreshComplete={showRefreshNotice}
        />
      </header>
      <AdventureNotice message={notice?.message} />
      <AdventureRosterTable
        rows={rows}
        columns={rosterClearColumns(clearNames)}
        checkingVisibility={checkingVisibility}
      />
    </>
  )
}
