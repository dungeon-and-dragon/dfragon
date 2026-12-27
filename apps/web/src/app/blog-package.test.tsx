// @vitest-environment jsdom
import { RouterProvider } from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { packagePricesUrl } from '#pages/blog/api/package-prices.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { analysis, packagePost, packagePrices } from '#testing/story-support/package-fixture'
import { server } from '#testing/test-support/msw-server'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#entities/blog', async (importOriginal) => {
  const blog = await importOriginal<typeof import('#entities/blog')>()
  const { packagePost } = await import('#testing/story-support/package-fixture')

  return { ...blog, publishedBlogPosts: [packagePost] }
})
vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

it('목록, 프리페치, 숨긴 탭에서는 조회하지 않고 글을 본 뒤 한 시간 동안 같은 시세를 쓴다', async ({
  onTestFinished
}) => {
  const requests: string[] = []
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  vi.stubGlobal('scrollTo', vi.fn())
  window.history.replaceState(null, '', '/blog')
  server.use(
    todayGradeHandlers.grade(85),
    http.get(API_BASE_URL + '/auth/session', () => HttpResponse.json({ account: null })),
    http.get(packagePricesUrl, ({ request }) => {
      requests.push(new URL(request.url).search)

      return HttpResponse.json(packagePrices)
    })
  )
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const router = getRouter()
  onTestFinished(async () => {
    await act(async () => root.unmount())
    router.options.context.queryClient.clear()
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(<RouterProvider router={router} />))
  expect(container.querySelector('.blog-index')?.textContent).toContain(packagePost.title)
  const article = { to: '/blog/$slug', params: { slug: packagePost.slug } } as const
  await act(async () => {
    await router.preloadRoute(article)
  })
  expect(requests).toEqual([])
  visibility.mockReturnValue('hidden')
  await act(async () => {
    await router.navigate(article)
  })
  expect(container.textContent).toContain('조회 중')
  expect(requests).toEqual([])
  visibility.mockReturnValue('visible')
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await vi.waitFor(() => expect(container.textContent).toContain('조회 완료'))
  const revision = '?revision=' + analysis.revision
  expect(requests).toEqual([revision])
  expect(container.querySelector('.package-summary')?.textContent).toContain('144,494원')
  expect(container.querySelector('table[aria-labelledby="latest"]')?.textContent).toContain(
    '141,416원'
  )
  const apply = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === '최신 시세를 희망가에 적용'
  )
  await act(async () => apply?.click())
  expect(container.querySelector('.package-summary')?.textContent).toContain('141,416원')

  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  await act(async () => {
    await router.navigate({ to: '/blog' })
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(59 * 60_000)
  })
  await act(async () => {
    await router.navigate(article)
  })
  expect(container.textContent).toContain('조회 완료')
  expect(container.querySelector('.package-summary')?.textContent).toContain('144,494원')
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2 * 60_000)
    window.dispatchEvent(new Event('offline'))
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })
  expect(requests).toEqual([revision])
  await act(async () => {
    await router.navigate({ to: '/blog' })
  })
  await act(async () => {
    await router.navigate(article)
  })
  expect(requests).toEqual([revision, revision])
})
