// @vitest-environment jsdom
import { RouterProvider } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { BlogPost } from '#entities/blog'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

vi.mock('#entities/blog', async (importOriginal) => {
  const original = await importOriginal<typeof import('#entities/blog')>()
  const publishedBlogPosts: readonly BlogPost[] = [
    {
      slug: 'find-party',
      title: '파티원 이름으로 찾기',
      published: true,
      publishedAt: '2026-12-19T09:20:00Z',
      lead: '화면에서 읽은 파티원 이름으로 캐릭터를 찾습니다.',
      sections: [{ id: 'result', title: '검색 결과', body: '파티원의 결과를 확인합니다.' }]
    }
  ]

  return { ...original, publishedBlogPosts }
})

vi.mock('#pages/home', async (importOriginal) => {
  const original = await importOriginal<typeof import('#pages/home')>()
  const publicFeedNotices: typeof original.publicFeedNotices = [
    {
      id: 'price-tool',
      category: 'tool',
      title: '소울 결정 가격',
      excerpt: '소울 결정의 경매장 가격을 비교합니다.',
      publishedAt: '2026-12-20T09:20:00Z',
      to: '/soul-prices'
    }
  ]

  return { ...original, publicFeedNotices }
})

it('공지사항에서 블로그 탭의 글을 열고 뒤로 가면 같은 탭과 글 목록을 보여 준다', async () => {
  window.history.replaceState(null, '', '/notices')
  vi.stubGlobal('scrollTo', vi.fn())
  server.use(
    todayGradeHandlers.grade(85),
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account: null }))
  )
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const router = getRouter()

  function displayedEntries(): (string | null)[] {
    return [...container.querySelectorAll('main [role="tabpanel"] h2')].map(
      (title) => title.textContent
    )
  }

  try {
    await act(async () => root.render(<RouterProvider router={router} />))
    expect(displayedEntries()).toEqual(['소울 결정 가격', '파티원 이름으로 찾기'])

    const tab = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
      (button) => button.textContent === '블로그1'
    )!

    await act(async () => tab.click())
    expect(window.location.search).toBe('?category=blog')
    expect(displayedEntries()).toEqual(['파티원 이름으로 찾기'])

    const post = container.querySelector<HTMLAnchorElement>('main h2 a')!
    expect(post.getAttribute('href')).toBe('/blog/find-party')
    await act(async () => post.click())
    expect(window.location.pathname).toBe('/blog/find-party')
    await vi.waitFor(() =>
      expect(container.querySelector('main h1')?.textContent).toBe('파티원 이름으로 찾기')
    )

    await act(async () => window.history.back())
    await vi.waitFor(() =>
      expect(window.location.pathname + window.location.search).toBe('/notices?category=blog')
    )
    await vi.waitFor(() =>
      expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
        '블로그1'
      )
    )
    expect(displayedEntries()).toEqual(['파티원 이름으로 찾기'])
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})
