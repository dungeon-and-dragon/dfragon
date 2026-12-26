import type { CharacterSearchQuery } from '#entities/character'
import { CharacterSearchBox } from '#widgets/global-bar'
import { CharacterSearchResult } from './CharacterSearchResult'
import { SearchPanel } from './SearchPanel'

export function SimulatorSearchScreen({
  query
}: {
  query: CharacterSearchQuery
}): React.JSX.Element {
  const searched = query.characterName !== ''

  return (
    <div className="site-panels">
      <SearchPanel emptyTitle={searched ? undefined : '시뮬레이션할 캐릭터 검색'}>
        <CharacterSearchBox size="large" characterPage="simulator" />
      </SearchPanel>
      {searched && <CharacterSearchResult query={query} characterPage="simulator" />}
    </div>
  )
}
