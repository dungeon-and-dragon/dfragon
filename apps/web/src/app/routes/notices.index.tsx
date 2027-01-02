import { useSitePosts } from '#app/use-site-posts'
import { createFileRoute } from '@tanstack/react-router'
import { publishedBlogPosts, sitePostsQuery } from '#entities/blog'
import {
  siteFeedEntry,
  createFeedEntries,
  type FeedCategory,
  HomePage,
  parseFeedSearch,
  publicFeedNotices
} from '#pages/home'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/notices/')({
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ context }) => {
      await context.queryClient.fetchQuery(sitePostsQuery)
    }
  },
  ssr: true,
  // 알 수 없는 분류만으로 서버가 주소를 바꾸지 않도록 화면에서 분류를 해석한다.
  validateSearch: (search: Record<string, unknown>): { category?: unknown } => search,
  head: () =>
    pageHead({
      title: '공지사항',
      path: '/notices',
      description: 'DFragon의 새 도구와 업데이트 소식, 블로그 글을 분류별로 확인해 보세요.',
      indexed: !isDevelopmentSite
    }),
  component: NoticesRoute
})

function NoticesRoute(): React.JSX.Element {
  const { posts } = useSitePosts()

  const examples = createFeedEntries(publicFeedNotices, publishedBlogPosts).filter((entry) => {
    const kind = entry.category === 'blog' ? 'blog' : 'notice'

    return !posts.some((post) => post.kind === kind && post.slug === entry.id)
  })
  const entries = [...posts.map(siteFeedEntry), ...examples]
  const search = Route.useSearch()
  const { category = 'all' } = parseFeedSearch(search)
  const navigate = Route.useNavigate()

  function selectCategory(category: FeedCategory): void {
    const search = parseFeedSearch({ category })
    navigate({ search, replace: true, resetScroll: false })
  }

  return <HomePage category={category} entries={entries} onCategoryChange={selectCategory} />
}
