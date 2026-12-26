import { createFileRoute } from '@tanstack/react-router'
import { publishedBlogPosts } from '#entities/blog'
import {
  createFeedEntries,
  type FeedCategory,
  HomePage,
  parseFeedSearch,
  publicFeedNotices
} from '#pages/home'
import { pageHead } from '#shared/lib/page-head'

const entries = createFeedEntries(publicFeedNotices, publishedBlogPosts)

export const Route = createFileRoute('/notices')({
  ssr: true,
  // 알 수 없는 분류만으로 서버가 주소를 바꾸지 않도록 화면에서 분류를 해석한다.
  validateSearch: (search: Record<string, unknown>): { category?: unknown } => search,
  head: () => pageHead({ title: '공지사항', path: '/notices' }),
  component: NoticesRoute
})

function NoticesRoute(): React.JSX.Element {
  const search = Route.useSearch()
  const { category = 'all' } = parseFeedSearch(search)
  const navigate = Route.useNavigate()

  function selectCategory(category: FeedCategory): void {
    const search = parseFeedSearch({ category })
    navigate({ search, replace: true, resetScroll: false })
  }

  return <HomePage category={category} entries={entries} onCategoryChange={selectCategory} />
}
