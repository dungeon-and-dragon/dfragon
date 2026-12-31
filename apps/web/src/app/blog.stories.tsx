import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  HeadContent,
  RouterProvider
} from '@tanstack/react-router'
import { useState } from 'react'
import { type BlogPost, blogPostPath } from '#entities/blog'
import { BlogArticlePage, BlogIndexPage } from '#pages/blog'
import { pageHead } from '#shared/lib/page-head'
import { packagePost } from '#testing/story-support/package-fixture'
import { packagePriceHandlers } from '#pages/blog/api/package-prices.handlers'
import { storyBlogPosts } from '#testing/story-support/blog-fixture'
import { StoryMultisearchPage } from '#testing/story-support/StoryMultisearchPage'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { publishedForestBand } from '#testing/test-support/site-posts'
import { RootLayout } from './RootLayout'

function createBlogStoryRouter(initialPath: string, posts: readonly BlogPost[]) {
  const root = createRootRoute({
    component: () => (
      <>
        <HeadContent />
        <RootLayout />
      </>
    )
  })

  const article = createRoute({
    getParentRoute: () => root,
    path: '/blog/$slug',
    head: ({ params: { slug } }) => {
      const post = posts.find((item) => item.slug === slug)

      if (post === undefined) {
        return {}
      }

      const path = blogPostPath(slug)

      return pageHead({ title: post.title, path })
    },
    component: StoryArticle
  })

  const index = createRoute({
    getParentRoute: () => root,
    path: '/blog',
    head: () => pageHead({ title: '블로그', path: '/blog', indexed: false }),
    component: () => <BlogIndexPage posts={posts} />
  })

  const tool = createRoute({
    getParentRoute: () => root,
    path: '/lab/multisearch',
    head: () => pageHead({ title: '멀티서치', path: '/lab/multisearch' }),
    component: StoryMultisearchPage
  })

  const routeTree = root.addChildren([article, index, tool])
  const history = createMemoryHistory({ initialEntries: [initialPath] })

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

function BlogStory({ path, empty = false }: { path: string; empty?: boolean }): React.JSX.Element {
  const availablePosts = path === packagePath ? [packagePost] : storyBlogPosts
  const posts = empty ? [] : availablePosts
  const [router] = useState(() => createBlogStoryRouter(path, posts))

  return (
    <TestQueryClient>
      <RouterProvider router={router} />
    </TestQueryClient>
  )
}

const todayGrade = todayGradeHandlers.grade(85)

const meta = {
  title: 'Screens/블로그',
  parameters: { layout: 'fullscreen', msw: [todayGrade] },
  component: BlogStory,
  render: (args) => <BlogStory key={args.path} {...args} />
} satisfies Meta<typeof BlogStory>

export default meta

type Story = StoryObj<typeof meta>

const firstPostPath = blogPostPath(storyBlogPosts[0].slug)

export const 목록: Story = {
  parameters: { msw: [...publishedForestBand, packagePriceHandlers.success] },
  args: { path: '/blog' },
  render: ({ path }) => <StoryRoute path={path} />
}

export const 글: Story = {
  args: { path: firstPostPath }
}

export const 비어있음: Story = {
  args: { path: '/blog', empty: true }
}

const packagePath = blogPostPath(packagePost.slug)

export const 주또주: Story = {
  ...목록,
  args: { path: packagePath }
}

export const 주또주판매중: Story = {
  name: '주또주 판매 중 예시',
  args: { path: packagePath },
  parameters: { msw: [todayGrade, packagePriceHandlers.success] }
}
