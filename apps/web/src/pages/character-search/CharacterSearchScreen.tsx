import { Link, useHydrated, useLocation } from '@tanstack/react-router'
import type { CharacterPage, CharacterSearchQuery } from '#entities/character'
import { TitleBox, TitleStat } from '#shared/ui/TitleBox'
import { searchScopeOptions } from '#shared/config/server-options'
import { CharacterSearchBox } from '#widgets/global-bar'
import { AdventureSearchResult } from './AdventureSearchResult'
import { CharacterSearchResult } from './CharacterSearchResult'
import { SearchPanel } from './SearchPanel'

declare module '@tanstack/react-router' {
  interface HistoryState {
    adventureDraft?: string
  }
}

export function CharacterSearchScreen({
  query,
  characterPage = 'detail'
}:
  | {
      query?: CharacterSearchQuery | { adventureName: string } | undefined
      characterPage?: 'detail'
    }
  | { query: CharacterSearchQuery; characterPage: 'simulator' }): React.JSX.Element {
  const hydrated = useHydrated()
  const draft = useLocation({
    select: ({ state }) =>
      hydrated && characterPage === 'detail' ? state.adventureDraft : undefined
  })
  const characterQuery = query !== undefined && 'characterName' in query ? query : undefined

  if (
    query === undefined ||
    (characterPage === 'simulator' && characterQuery?.characterName === '')
  ) {
    return (
      <SearchPanel showLogo={characterPage === 'simulator'}>
        <CharacterSearchBox
          key={draft}
          size="large"
          characterPage={characterPage}
          initialQuery={characterQuery}
          adventureDraft={draft}
        />
        {characterPage === 'detail' && (
          <Link
            to="/amplify"
            className="focus-ring-inset mt-4 flex min-h-control-md w-full max-w-[640px] items-center justify-center rounded-control bg-canvas px-4 py-2 font-semibold text-signal hover:bg-control-hover"
          >
            강화, 증폭 기댓값 계산기
          </Link>
        )}
      </SearchPanel>
    )
  }

  const adventureName = 'adventureName' in query ? query.adventureName : undefined

  const results = (
    <>
      {characterQuery !== undefined && (
        <CharacterSearchResult query={characterQuery} characterPage={characterPage} />
      )}
      {adventureName !== undefined && <AdventureSearchResult adventureName={adventureName} />}
    </>
  )

  return <CharacterSearchPanel query={query} results={results} characterPage={characterPage} />
}

export function CharacterSearchPanel({
  query,
  results,
  characterPage = 'detail'
}: {
  query: CharacterSearchQuery | { adventureName: string }
  results: React.ReactNode
  characterPage?: CharacterPage
}): React.JSX.Element {
  const serverId = 'serverId' in query ? query.serverId : undefined
  const server = searchScopeOptions.find(({ id }) => id === serverId)
  const searchKey = JSON.stringify(query)

  return (
    <SearchPanel results={results}>
      <div className="w-full max-w-[640px] [&_.screen-head]:min-h-0 [&_.screen-head]:px-0">
        <TitleBox title="검색">
          {server !== undefined && <TitleStat label="서버" value={server.label} numeric={false} />}
        </TitleBox>
      </div>
      <CharacterSearchBox
        key={searchKey}
        size="large"
        characterPage={characterPage}
        initialQuery={query}
      />
    </SearchPanel>
  )
}
