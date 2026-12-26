import { getRouteApi } from '@tanstack/react-router'
import { CharacterSearchScreen } from './CharacterSearchScreen'

const route = getRouteApi('/search')

export function CharacterSearchPage(): React.JSX.Element {
  const query = route.useSearch()
  const submitted =
    query.characterName !== undefined || query.adventureName !== undefined ? query : undefined

  return <CharacterSearchScreen query={submitted} />
}
