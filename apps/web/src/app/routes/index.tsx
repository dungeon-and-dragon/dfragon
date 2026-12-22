import { PRODUCT_NAME } from '@dfragon/lib'
import { createFileRoute } from '@tanstack/react-router'
import { publishedBlogPosts } from '#entities/blog'
import {
  createFeedEntries,
  type FeedCategory,
  HomePage,
  parseFeedSearch,
  publicFeedNotices
} from '#pages/home'
import { pageHead, siteUrl } from '#shared/lib/page-head'

const entries = createFeedEntries(publicFeedNotices, publishedBlogPosts)

export const Route = createFileRoute('/')({
  ssr: true,
  // 알 수 없는 분류만으로 서버가 주소를 바꾸지 않도록 화면에서 분류를 해석한다.
  validateSearch: (search: Record<string, unknown>): { category?: unknown } => search,
  head: () => {
    const url = siteUrl('/')
    const structuredData = {
      '@type': 'WebSite',
      name: PRODUCT_NAME,
      alternateName: '디프래곤',
      url
    }

    return pageHead({ title: '최근 소식', path: '/', structuredData })
  },
  component: HomeRoute
})

function HomeRoute(): React.JSX.Element {
  const search = Route.useSearch()
  const { category = 'all' } = parseFeedSearch(search)
  const navigate = Route.useNavigate()

  function selectCategory(category: FeedCategory): void {
    const search = parseFeedSearch({ category })
    navigate({ search, replace: true, resetScroll: false })
  }

  return <HomePage category={category} entries={entries} onCategoryChange={selectCategory} />
}
