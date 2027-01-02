// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://dev.dfragon.com/"}
import { forestBand, publishedForestBand } from '#testing/test-support/site-posts'
import { RouterProvider } from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { packageSnapshotQuery } from '#pages/blog'
import { packagePricesUrl } from '#pages/blog/api/package-prices.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

beforeEach(() => localStorage.clear())

it.each(['공지사항', '블로그'])(
  '개발 사이트 푸터의 %s에서 숲속의 유랑악단 글을 열고 골드 기준 원화를 바꾼다',
  async (from) => {
    window.history.replaceState(null, '', '/terms')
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
    const path = from === '공지사항' ? '/notices' : '/blog'
    const footerLink = container.querySelector<HTMLAnchorElement>(`footer a[href="${path}"]`)!
    await act(async () => footerLink.click())
    expect(window.location.pathname).toBe(path)
    expect(footerLink.getAttribute('aria-current')).toBe('page')
    const link = await vi.waitFor(() => {
      const article = container.querySelector<HTMLAnchorElement>('main a[href="/blog/forest-band"]')
      expect(article).not.toBeNull()

      return article!
    })
    expect(link.target).toBe('')
    await act(async () => link.click())
    expect(window.location.pathname).toBe('/blog/forest-band')
    expect(container.querySelector('aside nav a[aria-current="page"]')).toBeNull()
    await vi.waitFor(() => expect(container.querySelector('.pkg27-kpi-grid')).not.toBeNull())
    expect(container.querySelector('input[aria-label$="판매 희망가 (골드)"]')).toBeNull()
    const rate = container.querySelector<HTMLInputElement>(
      'input[aria-label="100만 골드당 원화 (원)"]'
    )!
    expect(rate.inputMode).toBe('numeric')
    expect(rate.value).toBe('1,000')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(rate, '900')
      rate.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('39,879원')
    server.use(
      http.get('*/site-posts', () => HttpResponse.json({ posts: [] })),
      http.get('*/site-posts/blog/forest-band', () => new HttpResponse(null, { status: 404 }))
    )
    await act(async () => {
      await router.navigate({ to: path })
    })
    expect(container.querySelector('main a[href="/blog/forest-band"]')).toBeNull()
    await act(async () => {
      await router.navigate({ to: '/blog/$slug', params: { slug: 'forest-band' } })
    })
    expect(container.querySelector('.pkg27-kpi-grid')).toBeNull()
    expect(container.textContent).toContain('없는 주소입니다.')
  }
)

it('공지사항 갱신이 늦어도 블로그로 옮긴 뒤 숨긴 글을 다시 표시하지 않는다', async () => {
  window.history.replaceState(null, '', '/notices')
  vi.stubGlobal('scrollTo', vi.fn())
  const pending = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  server.use(
    todayGradeHandlers.grade(85),
    http.get(API_BASE_URL + '/auth/session', () => HttpResponse.json({ account: null })),
    ...publishedForestBand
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
  await vi.waitFor(() =>
    expect(container.querySelector('main a[href="/blog/forest-band"]')).not.toBeNull()
  )
  server.use(
    http.get('*/site-posts', async () => {
      started.resolve()
      await pending.promise

      return HttpResponse.json({ posts: [{ ...forestBand, hasBody: true }] })
    })
  )
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
    await started.promise
  })
  server.use(http.get('*/site-posts', () => HttpResponse.json({ posts: [] })))
  await act(async () => {
    const navigation = router.navigate({ to: '/blog' })
    pending.resolve()
    await navigation
  })
  expect(container.querySelector('.blog-index')).not.toBeNull()
  expect(container.querySelector('.blog-index')?.textContent).not.toContain(forestBand.title)
})

async function renderAwakening(now: string, getRate?: () => number, getListing = () => 30_000_000) {
  const slug = 'custom-awakening'
  const article = { ...forestBand, slug, title: '2027 각성의 서', analysisKey: '2027-awakening' }
  const requests: string[] = []
  window.history.replaceState(null, '', '/blog/' + slug)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(now))
  server.use(
    http.get('*/site-posts', () =>
      HttpResponse.json({
        posts: [
          { ...article, hasBody: true },
          { ...forestBand, hasBody: true }
        ]
      })
    ),
    http.get('*/site-posts/blog/' + slug, () =>
      HttpResponse.json({ ...article, bodyMarkdown: '판매 경로별 비교' })
    ),
    todayGradeHandlers.grade(85),
    http.get(API_BASE_URL + '/auth/session', () => HttpResponse.json({ account: null })),
    http.get('*/blog/packages/2027-awakening/history', () =>
      HttpResponse.json({
        slug: article.analysisKey,
        revision: '2027-01-01.1',
        observedFrom: null,
        ended: false,
        scheduledAt: [],
        items: {}
      })
    ),
    http.get('*/blog/packages/2027-awakening/snapshot', ({ request }) => {
      requests.push(new URL(request.url).search)

      return HttpResponse.json({
        slug: article.analysisKey,
        revision: '2027-01-01.1',
        goldRate: getRate && {
          wonPerMillionGold: getRate(),
          checkedAt: '2027-01-27T15:00:00.000Z',
          sampleCount: 7
        },
        quotes: [
          {
            marketId: 'awakening-bundle',
            kind: 'listing',
            gold: getListing(),
            checkedAt: '2027-01-27T20:50:02.000Z'
          },
          {
            marketId: 'awakening-bundle',
            kind: 'sales',
            gold: 29_000_000,
            checkedAt: '2027-01-27T20:50:02.000Z'
          }
        ]
      })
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
    vi.unstubAllGlobals()
  })
  await act(async () => root.render(<RouterProvider router={router} />))

  return { container, requests, queryClient: router.options.context.queryClient }
}

it('판매 종료 후 글 주소가 바뀌어도 각성의 서 분석 키로 마지막 시세를 읽는다', async () => {
  const { container, requests } = await renderAwakening('2027-02-01T12:00:00+09:00')
  await vi.waitFor(() =>
    expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('65,000원')
  )
  expect(requests).toEqual(['?revision=2027-01-01.1'])
  expect(container.querySelector('.pkg27-status-bar')?.textContent).toContain('판매 종료')
  const otherArticle = container.querySelector<HTMLAnchorElement>(
    '.blog-rail a[href="/blog/forest-band"]'
  )
  expect(otherArticle?.target).toBe('_blank')
  expect(otherArticle?.relList.contains('noopener')).toBe(true)
  expect(container.querySelector<HTMLAnchorElement>('.blog-rail a[href="#summary"]')?.target).toBe(
    ''
  )
  expect(container.textContent).not.toContain('실사용 가치')
  expect(container.textContent).not.toContain('대체 시세')
  expect(container.querySelectorAll('[data-layout="rounds"] tbody tr')).toHaveLength(11)
  const ninth = container.querySelector('[data-layout="rounds"] tbody tr:nth-child(9)')!
  expect(ninth.textContent).toContain('3개')
  expect(ninth.querySelectorAll('img')).toHaveLength(1)
  expect(ninth.querySelector('img')?.getAttribute('src')).toBe('/media/package/677/bonus-9.png')
})

it('골드 환산 시세가 갱신돼도 직접 입력한 값은 유지하고 비우면 최신 시세를 적용한다', async () => {
  let rate = 600
  const { container, queryClient } = await renderAwakening('2027-01-28T05:51:00+09:00', () => rate)
  const input = await vi.waitFor(() => {
    const field = container.querySelector<HTMLInputElement>(
      'input[aria-label="100만 골드당 원화 (원)"]'
    )
    expect(field?.value).toBe('600')

    return field!
  })
  const updateRate = async (value: number) => {
    rate = value
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: packageSnapshotQuery.queryKey })
    })
  }
  const enter = async (value: string) => {
    await act(async () => {
      input.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => input.blur())
  }

  await updateRate(610)
  await vi.waitFor(() => expect(input.value).toBe('610'))
  await enter('700')
  await updateRate(620)
  expect(input.value).toBe('700')
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('152,300원')
  await enter('')
  await vi.waitFor(() => expect(input.value).toBe('620'))
  expect(container.querySelector('.pkg27-kpi-grid')?.textContent).toContain('175,580원')
})

it('판매 희망가를 회차별 부담액에 반영하고 입력란을 비우면 최신 최저 등록가를 적용한다', async () => {
  let listing = 30_000_000
  const { container, queryClient } = await renderAwakening(
    '2027-01-28T05:51:00+09:00',
    undefined,
    () => listing
  )
  const enter = async (input: HTMLInputElement, value: string) => {
    await act(async () => {
      input.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const manualTab = await vi.waitFor(() => {
    const button = [...container.querySelectorAll('button')].find(
      (item) => item.textContent === '판매 희망가'
    )
    expect(button).not.toBeUndefined()

    return button!
  })
  await act(async () => manualTab.click())
  const bundle = await vi.waitFor(() => {
    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="2027 각성의 서 패키지 판매 희망가 (골드)"]'
    )
    expect(input?.placeholder).toBe('30,000,000')

    return input!
  })
  const summary = container.querySelector('.pkg27-kpi-grid')!
  const amplify = container.querySelector<HTMLInputElement>(
    'input[aria-label="황금빛 장비 증폭권[골고라이언] 상자 판매 희망가 (골드)"]'
  )!
  const rate = container.querySelector<HTMLInputElement>(
    'input[aria-label="100만 골드당 원화 (원)"]'
  )!

  expect(bundle.value).toBe('')
  expect(amplify.placeholder).toBe('')
  await enter(bundle, '0')
  expect(summary.textContent).toContain('356,000원패키지 판매')
  await enter(bundle, '25000000')
  expect(summary.textContent).toContain('113,500원패키지 판매')
  await enter(bundle, '1.5')
  expect(bundle.getAttribute('aria-invalid')).toBe('true')
  expect(summary.textContent).toContain('113,500원패키지 판매')
  await enter(amplify, '45000000')
  expect(bundle.value).toBe('25,000,000')
  expect(summary.textContent).toContain('50,450원코인 교환')
  expect(
    container.querySelector('[data-layout="rounds"] tbody tr:nth-child(10)')?.textContent
  ).toContain('50,450원')

  await enter(rate, '600')
  expect(summary.textContent).toContain('172,670원코인 교환')
  listing = 50_000_000
  await act(async () => {
    await queryClient.refetchQueries({ queryKey: packageSnapshotQuery.queryKey })
  })
  await vi.waitFor(() => expect(bundle.placeholder).toBe('50,000,000'))
  expect(bundle.value).toBe('25,000,000')
  expect(amplify.value).toBe('45,000,000')
  expect(summary.textContent).toContain('172,670원코인 교환')
  expect(bundle.closest('tr')?.textContent).toContain('5,000만2,900만')
  await enter(bundle, '')
  expect(bundle.value).toBe('')
  expect(amplify.value).toBe('45,000,000')
  expect(summary.textContent).toContain('65,000원패키지 판매')
})
