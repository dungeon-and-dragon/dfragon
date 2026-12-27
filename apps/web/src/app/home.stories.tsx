import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useNavigate
} from '@tanstack/react-router'
import { useState } from 'react'
import { BlogArticlePage, BlogIndexPage } from '#pages/blog'
import { CharacterSearchPage, parseCharacterSearchEntry } from '#pages/character-search'
import {
  createFeedEntries,
  type FeedCategory,
  HomePage,
  parseFeedSearch,
  SoulPricesPage
} from '#pages/home'
import { soulPricesHandlers } from '#pages/home/api/soul-prices.handlers'
import { storyBlogPosts } from '#testing/story-support/blog-fixture'
import { StoryMultisearchPage } from '#testing/story-support/StoryMultisearchPage'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { SiteFrame } from './SiteFrame'

const exampleFeed = createFeedEntries(
  [
    {
      id: 'soul-prices',
      category: 'tool',
      title: '소울 결정 가격',
      excerpt: '소울 결정의 경매장 가격과 계시 한 개당 가격을 비교할 수 있습니다.',
      publishedAt: '2026-12-21T10:30:00+09:00',
      image: { src: './boards/web2811/ice.png', width: 1024, height: 512 },
      to: '/soul-prices'
    },
    {
      id: 'skill-pick-rates',
      category: 'stats',
      title: '직업별 스킬 채택률과 개화 분포 집계',
      excerpt: '전직별 스킬 채택률과 개화 Ⅰ, Ⅱ의 선택 비율을 집계했습니다.',
      publishedAt: '2026-12-19T09:00:00+09:00',
      baselineDate: '2026-12-18'
    },
    {
      id: 'enchant-prices',
      category: 'update',
      title: '마부 현황, 경매장 카드 최저가 비교 열 추가',
      excerpt: '부위별 마법부여 카드의 경매장 최저가와 보주 가격을 나란히 비교할 수 있습니다.',
      publishedAt: '2026-11-18T11:30:00+09:00'
    }
  ],
  storyBlogPosts
)

function createFeedStoryRouter(empty: boolean) {
  const posts = empty ? [] : storyBlogPosts
  const entries = empty ? [] : exampleFeed
  const root = createRootRoute({
    component: () => (
      <SiteFrame blogPosts={posts}>
        <Outlet />
      </SiteFrame>
    )
  })

  const search = createRoute({
    getParentRoute: () => root,
    path: '/',
    validateSearch: parseCharacterSearchEntry,
    component: CharacterSearchPage
  })

  const notices = createRoute({
    getParentRoute: () => root,
    path: '/notices',
    validateSearch: (search: Record<string, unknown>): { category?: unknown } => search,
    component: StoryFeed
  })

  const article = createRoute({
    getParentRoute: () => root,
    path: '/blog/$slug',
    component: StoryArticle
  })

  const blog = createRoute({
    getParentRoute: () => root,
    path: '/blog',
    component: () => <BlogIndexPage posts={posts} />
  })

  const tool = createRoute({
    getParentRoute: () => root,
    path: '/soul-prices',
    component: SoulPricesPage
  })

  const multisearch = createRoute({
    getParentRoute: () => root,
    path: '/lab/multisearch',
    component: StoryMultisearchPage
  })

  const routeTree = root.addChildren([search, notices, article, blog, tool, multisearch])
  const history = createMemoryHistory({ initialEntries: ['/notices'] })

  function StoryFeed(): React.JSX.Element {
    const search = notices.useSearch()
    const { category = 'all' } = parseFeedSearch(search)
    const navigate = useNavigate({ from: '/notices/' })

    function selectCategory(category: FeedCategory): void {
      const search = parseFeedSearch({ category })
      navigate({ to: '/notices', search, replace: true, resetScroll: false })
    }

    return <HomePage category={category} entries={entries} onCategoryChange={selectCategory} />
  }

  function StoryArticle(): React.JSX.Element | null {
    const { slug } = article.useParams()
    const post = posts.find((item) => item.slug === slug)

    if (post === undefined) {
      return null
    }

    return <BlogArticlePage post={post} posts={posts} />
  }

  return createRouter({ routeTree, history })
}

function HomeStory({ empty }: { empty: boolean }): React.JSX.Element {
  const [router] = useState(() => createFeedStoryRouter(empty))

  return (
    <TestQueryClient>
      <RouterProvider router={router} />
    </TestQueryClient>
  )
}

const todayGrade = todayGradeHandlers.grade(85)

const meta = {
  title: 'Screens/메인',
  component: HomeStory,
  parameters: { layout: 'fullscreen', msw: [todayGrade, soulPricesHandlers.prices] },
  render: (args) => <HomeStory key={String(args.empty)} {...args} />
} satisfies Meta<typeof HomeStory>

export default meta

type Story = StoryObj<typeof meta>

export const 메인: Story = { name: '공지사항', args: { empty: true } }

export const 예시소식: Story = { args: { empty: false } }
