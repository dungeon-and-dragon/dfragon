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
import { type BlogPost, blogPostPath } from '#entities/blog'
import {
  BrowserHostContext,
  ClientHostContext,
  ScreenCaptureProvider,
  WEB_CAPTURE_TEXTS
} from '#features/capture-search'
import { BlogArticlePage, BlogIndexPage } from '#pages/blog'
import { MultisearchPage } from '#pages/multisearch'
import { createStoryMultisearchHost } from '#pages/multisearch/api/multisearch.fixture'
import { pageHead } from '#shared/lib/page-head'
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
    component: StoryTool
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

function StoryTool(): React.JSX.Element {
  const [host] = useState(createStoryMultisearchHost)

  return (
    <BrowserHostContext value={host}>
      <ClientHostContext value={host}>
        <ScreenCaptureProvider texts={WEB_CAPTURE_TEXTS}>
          <MultisearchPage />
        </ScreenCaptureProvider>
      </ClientHostContext>
    </BrowserHostContext>
  )
}

function BlogStory({ path, empty = false }: { path: string; empty?: boolean }): React.JSX.Element {
  const posts = empty ? [] : storyBlogPosts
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

const storyBlogPosts = [
  {
    slug: 'multisearch-ocr',
    title: '멀티서치 OCR로 파티원 이름 읽기',
    published: true,
    publishedAt: '2026-12-19T18:20:00+09:00',
    lead: '게임 창 캡처에서 파티원 4명의 이름 칸을 잘라 내고, 반투명 배경 위의 비슷한 한글을 구분해 검색까지 이은 과정을 정리했습니다.',
    tool: { label: '멀티서치', to: '/lab/multisearch' },
    sections: [
      {
        id: 'capture',
        title: '게임 창에서 이름 영역 찾기',
        body: (
          <>
            <p>
              화면 공유를 시작하면 파티 창에서 각 파티원의 이름 영역을 찾습니다. 이름 칸의 위치는 창
              크기와 파티 구성에 따라 달라져, 파티 창의 기준점을 먼저 찾고 각 이름 칸을 잘라 냅니다.
            </p>
            <div className="table-scroll">
              <table className="table" style={{ minWidth: 460 }}>
                <caption>파티원 이름 인식과 조회</caption>
                <thead>
                  <tr>
                    <th scope="col">화면에서 읽은 이름</th>
                    <th scope="col">검색 결과</th>
                    <th scope="col">서버와 동명 캐릭터 확인</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>캐릭터1</td>
                    <td>단일 일치</td>
                    <td>카인</td>
                  </tr>
                  <tr>
                    <td>캐릭터2</td>
                    <td>동명 캐릭터</td>
                    <td>후보 2명</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )
      },
      {
        id: 'ocr',
        title: '반투명 배경에서 한글 읽기',
        body: (
          <p>
            게임의 파티 창 배경은 반투명이라 뒤에 무엇이 있는지에 따라 같은 글자도 다르게 보입니다.
            글자 영역을 흑백으로 나눈 뒤 획 주변의 노이즈를 줄여 OCR에 넘깁니다. 작은 글자에서는
            븜과 븡처럼 획이 비슷한 글자를 잘못 읽는 일이 있었습니다.
          </p>
        )
      },
      {
        id: 'search',
        title: '이름으로 캐릭터 검색하기',
        body: (
          <p>
            읽은 이름으로 캐릭터를 검색합니다. 이름이 같은 캐릭터가 여러 명이면 서버와 명성을 함께
            보고 골라야 합니다.
          </p>
        )
      }
    ]
  },
  {
    slug: '동명-파티원',
    title: '다른 서버에서 같은 이름을 쓰는 파티원을 찾는 법',
    published: true,
    publishedAt: '2026-11-12T19:00:00+09:00',
    lead: '여러 서버에서 검색한 이름이 일치할 때 검색 결과를 확인하는 과정을 정리했습니다.',
    tool: { label: '멀티서치', to: '/lab/multisearch' },
    sections: [
      {
        id: 'results',
        title: '서버와 명성으로 결과 확인하기',
        body: (
          <p>
            먼저 파티원 이름으로 전체 서버를 검색합니다. 검색 결과에서 서버와 명성을 함께 확인한 뒤
            파티원과 일치하는 캐릭터를 선택합니다.
          </p>
        )
      }
    ]
  }
] as const satisfies readonly BlogPost[]

const firstPostPath = blogPostPath(storyBlogPosts[0].slug)

export const 글: Story = {
  args: { path: firstPostPath }
}

export const 비어있음: Story = {
  args: { path: '/blog', empty: true }
}
