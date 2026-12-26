import type { CharacterSearchQuery } from '#entities/character'
import { CharacterSearchBox } from '#widgets/global-bar'
import { CharacterSearchResult } from './CharacterSearchResult'
import { SearchPanel } from './SearchPanel'

export function SimulatorSearchScreen({
  query
}: {
  query: CharacterSearchQuery
}): React.JSX.Element {
  const results =
    query.characterName === '' ? null : (
      <CharacterSearchResult query={query} characterPage="simulator" />
    )

  return (
    <SearchPanel results={results}>
      <CharacterSearchBox size="large" characterPage="simulator" initialQuery={query} />
    </SearchPanel>
  )
}
