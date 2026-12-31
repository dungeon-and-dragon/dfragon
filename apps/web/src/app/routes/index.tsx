import { PRODUCT_NAME } from '@dfragon/lib'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { CharacterSearchPage, parseCharacterSearchEntry } from '#pages/character-search'
import { pageHead, siteUrl } from '#shared/lib/page-head'

export const Route = createFileRoute('/')({
  ssr: ({ search }) =>
    search.status === 'success' &&
    search.value.characterName === undefined &&
    search.value.adventureName === undefined,
  validateSearch: parseCharacterSearchEntry,
  beforeLoad: ({ search, location }) => {
    if (
      search.characterName === undefined &&
      search.adventureName === undefined &&
      Object.hasOwn(location.search, 'category')
    ) {
      throw redirect({ to: '/notices', search: true, hash: true, replace: true, statusCode: 301 })
    }
  },
  head: ({ match }) => {
    const indexed =
      match.search.characterName === undefined && match.search.adventureName === undefined
    const titleSuffix = indexed ? `${PRODUCT_NAME} 디프래곤` : PRODUCT_NAME
    const url = siteUrl('/')
    const structuredData = {
      '@type': 'WebSite',
      name: PRODUCT_NAME,
      alternateName: '디프래곤',
      url
    }

    return pageHead({ title: '검색', titleSuffix, path: '/', indexed, structuredData })
  },
  component: CharacterSearchPage
})
