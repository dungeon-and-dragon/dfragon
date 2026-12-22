import type { CharacterSearchQuery } from '#entities/character'
import { CharacterSearchBox } from '#widgets/global-bar'
import { CharacterSearchResult } from './CharacterSearchResult'

export function SimulatorSearchScreen({
  query
}: {
  query: CharacterSearchQuery
}): React.JSX.Element {
  const searched = query.characterName !== ''

  return (
    <div className="site-panels">
      <div className="site-panel section flex min-w-0 justify-center px-4 pt-12 pb-12 md:p-3">
        <CharacterSearchBox size="large" characterPage="simulator" />
      </div>
      {searched && <CharacterSearchResult query={query} characterPage="simulator" />}
    </div>
  )
}
