import type { CharacterSearchQuery } from '#entities/character'
import { TitleBox, TitleStat } from '#shared/ui/TitleBox'
import { searchScopeOptions } from '#shared/config/server-options'
import { CharacterSearchBox } from '#widgets/global-bar'
import { AdventureSearchResult } from './AdventureSearchResult'
import { CharacterSearchResult } from './CharacterSearchResult'
import { SearchPanel } from './SearchPanel'

export function CharacterSearchScreen({
  query
}: {
  query?: CharacterSearchQuery | { adventureName: string } | undefined
}): React.JSX.Element {
  const adventureName =
    query !== undefined && 'adventureName' in query ? query.adventureName : undefined

  const characterQuery = query !== undefined && 'characterName' in query ? query : undefined
  const server = searchScopeOptions.find(({ id }) => id === characterQuery?.serverId)
  const searchKey = JSON.stringify(query)

  return (
    <div className="site-panels">
      <SearchPanel emptyTitle={query === undefined ? '캐릭터 또는 모험단 검색' : undefined}>
        {query !== undefined && (
          <div className="w-full max-w-[640px] [&_.screen-head]:min-h-0 [&_.screen-head]:px-0">
            <TitleBox title="검색">
              {server !== undefined && (
                <TitleStat label="서버" value={server.label} numeric={false} />
              )}
            </TitleBox>
          </div>
        )}
        <CharacterSearchBox key={searchKey} size="large" initialQuery={query} />
      </SearchPanel>
      {characterQuery !== undefined && (
        <CharacterSearchResult query={characterQuery} characterPage="detail" />
      )}
      {adventureName !== undefined && <AdventureSearchResult adventureName={adventureName} />}
    </div>
  )
}
