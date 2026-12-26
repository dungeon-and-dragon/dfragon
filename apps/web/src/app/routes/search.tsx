import { createFileRoute } from '@tanstack/react-router'
import { CharacterSearchPage, parseCharacterSearchEntry } from '#pages/character-search'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/search')({
  ssr: ({ search }) =>
    search.status === 'success' &&
    search.value.characterName === undefined &&
    search.value.adventureName === undefined,
  head: ({ match }) => {
    const indexed =
      match.search.characterName === undefined && match.search.adventureName === undefined

    return pageHead({ title: '검색', path: '/search', indexed })
  },
  validateSearch: parseCharacterSearchEntry,
  component: CharacterSearchPage
})
