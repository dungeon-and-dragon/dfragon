import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  HeadContent,
  Outlet,
  RouterProvider
} from '@tanstack/react-router'
import { useState } from 'react'
import { type BlogPost, blogPostPath, publishedBlogPosts } from '#entities/blog'
import { levelingHandlers } from '#entities/blog/api/leveling.handlers'
import { BlogArticlePage, BlogIndexPage } from '#pages/blog'
import { ProfessionsPage } from '#pages/professions'
import { pageHead } from '#shared/lib/page-head'
import { storyBlogPosts } from '#testing/story-support/blog-fixture'
import { StoryMultisearchPage } from '#testing/story-support/StoryMultisearchPage'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { SiteFrame } from './SiteFrame'

function createBlogStoryRouter(initialPath: string, posts: readonly BlogPost[]) {
  const root = createRootRoute({
    component: () => (
      <>
        <HeadContent />
        <SiteFrame blogPosts={posts}>
          <Outlet />
        </SiteFrame>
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

  const professions = createRoute({
    getParentRoute: () => root,
    path: '/professions',
    component: ProfessionsPage
  })
  const routeTree = root.addChildren([article, index, tool, professions])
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
  const articles = path === '/blog/professions-leveling' ? publishedBlogPosts : storyBlogPosts
  const posts = empty ? [] : articles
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

export const 글: Story = {
  args: { path: firstPostPath }
}

export const 비어있음: Story = {
  args: { path: '/blog', empty: true }
}

export const 전문직업: Story = {
  args: { path: '/blog/professions-leveling' },
  parameters: { publicWebTheme: true, msw: [todayGrade, ...levelingHandlers] }
}
