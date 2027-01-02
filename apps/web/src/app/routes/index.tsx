import { PRODUCT_NAME } from '@dfragon/lib'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { isPackageOnSale, listSitePosts, sitePostsQuery } from '#entities/blog'
import { CharacterSearchPage, parseCharacterSearchEntry } from '#pages/character-search'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead, siteUrl } from '#shared/lib/page-head'

const MENU_TIMEOUT_MS = 1_000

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
  loader: async ({ context }) => {
    if (typeof window === 'undefined' && isPackageOnSale(Date.now())) {
      await context.queryClient.prefetchQuery({
        ...sitePostsQuery,
        queryFn: () => listSitePosts(AbortSignal.timeout(MENU_TIMEOUT_MS))
      })
    }
  },
  head: ({ match }) => {
    const indexed =
      match.search.characterName === undefined && match.search.adventureName === undefined
    const url = siteUrl('/')
    const structuredData = {
      '@type': 'WebSite',
      name: PRODUCT_NAME,
      alternateName: '디프래곤',
      url
    }

    const head = pageHead({
      title: indexed ? '던파 캐릭터 검색, 장비 시뮬레이터' : '검색',
      path: '/',
      indexed,
      structuredData
    })
    if (indexed && !isDevelopmentSite) {
      head.meta.push({
        name: 'naver-site-verification',
        content: '410c3cc3cc10de92dfac94844fa712ff258d81f7'
      })
    }

    return head
  },
  component: CharacterSearchPage
})
