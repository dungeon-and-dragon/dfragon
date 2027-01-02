import { Button } from '@dfragon/ui'
import { useQuery } from '@tanstack/react-query'
import {
  type PublicAdventureWeekly,
  isSearchableAdventureName,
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
import { AdventureRosterLabel, AdventureRosterTable } from './AdventureRosterTable'
import { rosterClearColumns } from './roster-filter'

async function readWeekly(
  adventureName: string,
  signal: AbortSignal
): Promise<PublicAdventureWeekly> {
  const adventure = await requestPublicAdventureByName(adventureName, signal)
  if (!adventure.hasVisibleCharacters) {
    return { adventureName, adventureId: adventure.adventureId, characters: [], clearNames: [] }
  }

  return requestPublicAdventureWeekly(adventure, signal)
}

export function GuestAdventureSearch({
  adventureName = '',
  onAdventureOpen
}: {
  adventureName?: string
  onAdventureOpen: (name: string) => void
}): React.JSX.Element {
  const valid = isSearchableAdventureName(adventureName)
  const weekly = useQuery({
    queryKey: ['public-adventure-weekly', adventureName],
    queryFn: ({ signal }) => readWeekly(adventureName, signal),
    enabled: valid,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })
  useRecordAdventureSearch(adventureName, weekly.fetchStatus === 'idle' ? weekly.status : 'pending')

  async function retry(): Promise<void> {
    const result = await weekly.refetch()
    if (result.isSuccess && result.data.adventureName === adventureName) {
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

    if (weekly.isPending || (weekly.isError && weekly.isFetching)) {
      return <StateMessage kind="pending">모험단 조회 중</StateMessage>
    }

    if (weekly.isError) {
      return (
        <div className="flex flex-col items-center pb-4">
          <StateMessage kind="error">{weekly.error.message}</StateMessage>
          <Button size="sm" variant="secondary" onClick={retry}>
            다시 시도
          </Button>
        </div>
      )
    }

    if (weekly.data.characters.length === 0) {
      return <StateMessage kind="empty">공개 캐릭터가 없습니다.</StateMessage>
    }

    return (
      <GuestAdventureRoster
        key={weekly.data.adventureId}
        weekly={weekly.data}
        checkingVisibility={weekly.fetchStatus !== 'idle'}
      />
    )
  }

  const result = renderResult()

  return (
    <SearchPanel showLogo results={result && <div className="site-panel">{result}</div>}>
      <AdventureNameForm key={adventureName} initialName={adventureName} onAdventureOpen={search} />
    </SearchPanel>
  )
}

function GuestAdventureRoster({
  weekly,
  checkingVisibility
}: {
  weekly: PublicAdventureWeekly
  checkingVisibility: boolean
}): React.JSX.Element {
  const { adventureId, adventureName, characters, clearNames } = weekly
  const rows = characters.map((character) => ({ ...character, adventureId, adventureName }))

  return (
    <>
      <h1 className="flex min-h-(--height-row) min-w-0 items-center border-b border-line px-3 text-sm font-semibold text-fg">
        <AdventureRosterLabel name={adventureName} />
      </h1>
      <AdventureRosterTable
        rows={rows}
        columns={rosterClearColumns(clearNames)}
        checkingVisibility={checkingVisibility}
      />
    </>
  )
}
