// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://dev.dfragon.com/"}
import { forestBand, publishedForestBand } from '#testing/test-support/site-posts'
import { RouterProvider } from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { packagePricesUrl } from '#pages/blog/api/package-prices.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

it.each(['공지사항', '좌측 메뉴'])(
  '개발 사이트 %s에서 숲속의 유랑악단 글을 열고 골드 기준 원화를 바꾼다',
  async (from) => {
    window.history.replaceState(null, '', '/notices')
    vi.stubGlobal('scrollTo', vi.fn())
    server.use(
      ...publishedForestBand,
      todayGradeHandlers.grade(85),
      http.get(API_BASE_URL + '/auth/session', () => HttpResponse.json({ account: null })),
      http.get(packagePricesUrl, () => new HttpResponse(null, { status: 404 }))
    )
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const router = getRouter()
    onTestFinished(async () => {
      await act(async () => root.unmount())
      router.options.context.queryClient.clear()
      container.remove()
      vi.unstubAllGlobals()
    })
    await act(async () => root.render(<RouterProvider router={router} />))
    const source = from === '공지사항' ? 'main' : 'aside nav'
    await vi.waitFor(() =>
      expect(container.querySelector(source + ' a[href="/blog/forest-band"]')).not.toBeNull()
    )
    const link = container.querySelector<HTMLAnchorElement>(
      source + ' a[href="/blog/forest-band"]'
    )!
    await act(async () => link.click())
    expect(window.location.pathname).toBe('/blog/forest-band')
    expect(container.querySelector('aside nav a[aria-current="page"]')?.textContent).toBe(
      '숲속의 유랑악단 패키지 주또주 분석'
    )
    await vi.waitFor(() => expect(container.querySelector('.package-summary')).not.toBeNull())
    const rate = container.querySelector<HTMLInputElement>(
      'input[aria-label="100만 골드당 기준 원화 (원)"]'
    )!
    expect(rate.inputMode).toBe('numeric')
    expect(rate.value).toBe('1,000')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(rate, '900')
      rate.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(container.querySelector('.package-summary')?.textContent).toContain('39,879원')
    const pending = Promise.withResolvers<void>()
    const started = Promise.withResolvers<void>()

    if (from === '좌측 메뉴') {
      server.use(
        http.get('*/site-posts', async () => {
          started.resolve()
          await pending.promise

          return HttpResponse.json({ posts: [{ ...forestBand, hasBody: true }] })
        })
      )
      await act(async () => {
        await router.navigate({ to: '/terms' })
        await started.promise
      })
    }

    server.use(
      http.get('*/site-posts', () => HttpResponse.json({ posts: [] })),
      http.get('*/site-posts/blog/forest-band', () => new HttpResponse(null, { status: 404 }))
    )
    await act(async () => {
      if (from === '좌측 메뉴') {
        const navigation = router.navigate({ to: '/blog' })
        pending.resolve()
        await navigation
        expect(container.querySelector('.blog-index')?.textContent).not.toContain(forestBand.title)
      } else {
        await router.navigate({ to: '/terms' })
      }
    })
    await vi.waitFor(() =>
      expect(container.querySelector('aside nav a[href="/blog/forest-band"]')).toBeNull()
    )
    await act(async () => {
      await router.navigate({ to: '/blog/$slug', params: { slug: 'forest-band' } })
    })
    expect(container.querySelector('.package-summary')).toBeNull()
    expect(container.textContent).toContain('없는 주소입니다.')
  }
)

it('첫 메뉴 응답이 늦어도 화면을 옮긴 뒤 숨긴 글을 다시 표시하지 않는다', async () => {
  window.history.replaceState(null, '', '/privacy')
  vi.stubGlobal('scrollTo', vi.fn())
  const pending = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  server.use(
    todayGradeHandlers.grade(85),
    http.get(API_BASE_URL + '/auth/session', () => HttpResponse.json({ account: null })),
    http.get('*/site-posts', async () => {
      started.resolve()
      await pending.promise

      return HttpResponse.json({ posts: [{ ...forestBand, hasBody: true }] })
    })
  )
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const router = getRouter()
  onTestFinished(async () => {
    pending.resolve()
    await act(async () => root.unmount())
    router.options.context.queryClient.clear()
    container.remove()
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(<RouterProvider router={router} />))
  await started.promise
  server.use(http.get('*/site-posts', () => HttpResponse.json({ posts: [] })))
  await act(async () => {
    await router.navigate({ to: '/terms' })
    pending.resolve()
  })
  await vi.waitFor(() =>
    expect(router.options.context.queryClient.getQueryData(['site-posts'])).toEqual([])
  )
  expect(container.querySelector('aside nav a[href="/blog/forest-band"]')).toBeNull()
})
