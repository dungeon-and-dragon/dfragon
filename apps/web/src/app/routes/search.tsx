import { createFileRoute } from '@tanstack/react-router'
import { CharacterSearchPage, parseCharacterSearchEntry } from '#pages/character-search'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/search')({
  ssr: ({ search }) => search.status === 'success' && search.value.characterName === undefined,
  head: ({ match }) => {
    const indexed = match.search.characterName === undefined

    return pageHead({ title: '캐릭터 검색', path: '/search', indexed })
  },
  validateSearch: parseCharacterSearchEntry,
  component: CharacterSearchPage
})
