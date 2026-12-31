import type { CharacterSearchQuery } from '#entities/character'
import { CharacterSearchScreen } from './CharacterSearchScreen'

export function SimulatorSearchScreen({
  query
}: {
  query: CharacterSearchQuery
}): React.JSX.Element {
  return <CharacterSearchScreen query={query} characterPage="simulator" />
}
