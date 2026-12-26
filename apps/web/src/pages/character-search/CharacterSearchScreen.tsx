import type { CharacterSearchQuery } from '#entities/character'
import { TitleBox, TitleStat } from '#shared/ui/TitleBox'
import { searchScopeOptions } from '#shared/config/server-options'
import { CharacterSearchBox } from '#widgets/global-bar'
import { AdventureSearchResult } from './AdventureSearchResult'
import { CharacterSearchResult } from './CharacterSearchResult'

export function CharacterSearchScreen({
  query
}: {
  query?: CharacterSearchQuery | { adventureName: string } | undefined
}): React.JSX.Element {
  if (query === undefined) {
    return (
      <div className="site-panel site-panel-fill flex min-w-0 items-center justify-center p-4">
        <CharacterSearchBox size="large" />
      </div>
    )
  }

  const adventureName = 'adventureName' in query ? query.adventureName : undefined
  const characterQuery = 'characterName' in query ? query : undefined
  const server = searchScopeOptions.find(({ id }) => id === characterQuery?.serverId)
  const searchKey = JSON.stringify(query)

  return (
    <div className="site-panels">
      <div className="site-panel">
        <div className="mx-auto flex w-full max-w-[672px] flex-col md:[&_.screen-head]:min-h-0">
          <TitleBox title="검색">
            {server !== undefined && (
              <TitleStat label="서버" value={server.label} numeric={false} />
            )}
          </TitleBox>
          <div className="min-w-0 px-4 pt-4 pb-12 md:px-3 md:pt-0 md:pb-3">
            <CharacterSearchBox key={searchKey} size="large" initialQuery={query} />
          </div>
        </div>
      </div>
      {characterQuery !== undefined && (
        <CharacterSearchResult query={characterQuery} characterPage="detail" />
      )}
      {adventureName !== undefined && <AdventureSearchResult adventureName={adventureName} />}
    </div>
  )
}
