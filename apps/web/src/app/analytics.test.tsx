// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://dfragon.com/"}
import { RouterProvider } from '@tanstack/react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

vi.mock('#app/RootLayout', () => ({ RootLayout: () => <main /> }))

afterEach(() => {
  vi.unstubAllGlobals()
  document.querySelector('script[src*="clarity.ms"]')?.remove()
  delete window.clarity
  localStorage.clear()
})

async function openSearch() {
  window.history.replaceState(null, '', '/?characterName=hidden-name')
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response())
  vi.stubGlobal('fetch', send)
  vi.stubGlobal('scrollTo', vi.fn())
  const router = getRouter()
  const root = createRoot(document.createElement('div'))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    router.options.context.queryClient.clear()
  })
  await act(async () => root.render(<RouterProvider router={router} />))

  return { router, send }
}

it('쿠키 동의를 부여하지 않고 녹화를 시작하고 PostHog에는 화면 종류만 보낸다', async () => {
  const { router, send } = await openSearch()
  expect(document.querySelectorAll('script[src*="clarity.ms"]')).toHaveLength(1)
  expect(window.clarity?.q).toContainEqual([
    'consentv2',
    { ad_Storage: 'denied', analytics_Storage: 'denied' }
  ])
  expect(send).toHaveBeenCalledTimes(1)
  const [endpoint, request] = send.mock.calls[0]
  expect(endpoint).toBe('https://us.i.posthog.com/i/v0/e/')
  expect(request?.referrerPolicy).toBe('no-referrer')
  expect(request?.credentials).toBe('omit')
  const body = String(request?.body)
  expect(body).not.toContain('hidden-name')
  const first = JSON.parse(body)
  expect(first.properties.$pathname).toBe('/search/character')
  expect(first.distinct_id).toBeTruthy()
  expect(first.properties.$session_id).toBe(first.distinct_id)

  await act(async () => {
    await router.navigate({
      to: '/account/adventure-verification',
      search: { adventureId: '424242' }
    })
  })
  expect(send).toHaveBeenCalledTimes(2)
  const next = JSON.parse(String(send.mock.calls[1][1]?.body))
  expect(next.properties.$pathname).toBe('/account/adventure-verification')
  expect(next.distinct_id).toBe(first.distinct_id)
  expect(localStorage.length).toBe(0)

  localStorage.setItem('dfragon:analytics-opt-out', '1')
  window.dispatchEvent(
    new StorageEvent('storage', { key: 'dfragon:analytics-opt-out', newValue: '1' })
  )
  expect(window.clarity?.q).toContainEqual(['stop'])
  await act(async () => {
    await router.navigate({ to: '/privacy' })
  })
  expect(send).toHaveBeenCalledTimes(2)
})

it('분석을 끈 브라우저는 처음 방문하거나 화면을 옮겨도 두 서비스에 요청하지 않는다', async () => {
  localStorage.setItem('dfragon:analytics-opt-out', '1')
  const { router, send } = await openSearch()
  await act(async () => {
    await router.navigate({ to: '/privacy' })
  })
  expect(document.querySelector('script[src*="clarity.ms"]')).toBeNull()
  expect(send).not.toHaveBeenCalled()
})
