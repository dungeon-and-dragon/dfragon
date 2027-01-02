import { getRouteApi } from '@tanstack/react-router'
import { parseCharacterSearch } from './character-search-params'
import { SimulatorSearchScreen } from './SimulatorSearchScreen'

const route = getRouteApi('/simulator')

export function SimulatorSearchPage(): React.JSX.Element {
  const search = route.useSearch()
  const query = search.characterName === undefined ? parseCharacterSearch({}) : search

  return <SimulatorSearchScreen query={query} />
}
