// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider
} from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountSessionProvider } from '#entities/account'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { registerPageExitConfirmation } from '#shared/lib/confirmPageExit'
import { server } from '#testing/test-support/msw-server'
import { SiteAccountBar } from './SiteAccount'
import { SitePathTrail } from './SitePathTrail'

const member = { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function expectTrail(trail: Element, parents: readonly string[], current: string) {
  expect(trail.textContent).toBe([...parents, current].join(''))
  expect(trail.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(parents.length)
  expect([...trail.querySelectorAll('.text-fg-muted')].map((item) => item.textContent)).toEqual(
    parents
  )
  expect(trail.querySelectorAll('.font-semibold')).toHaveLength(1)
  expect(trail.lastElementChild?.matches('.font-semibold.text-fg.truncate')).toBe(true)
  expect(trail.lastElementChild?.textContent).toBe(current)
}

async function renderAccountBar(path: string, title?: string) {
  const history = createMemoryHistory({ initialEntries: [path] })
  const meta = title ? [{ title: `${title} - DFragon` }] : []
  const routeTree = createRootRoute({
    component: SiteAccountBar,
    head: () => ({ meta })
  })

  const router = createRouter({ history, routeTree })
  await act(async () =>
    root.render(
      <AccountSessionProvider>
        <RouterProvider router={router} />
      </AccountSessionProvider>
    )
  )
}

it.each([
  { path: '/adventures', account: member, title: '모험단' },
  { path: '/account/adventure-verification', account: member, title: '모험단 인증' },
  { path: '/account/consent', account: null, title: '가입 약관' },
  { path: '/find', account: null, title: '조건 검색' }
])(
  '$path 상단 바에는 경로와 별도 로그아웃 버튼 없이 계정 메뉴나 로그인만 표시한다',
  async ({ path, account, title }) => {
    server.use(http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account })))
    await renderAccountBar(path, title)

    const header = container.querySelector('header')!
    const control = header.querySelector(account ? 'button[aria-label="계정 메뉴"]' : 'a')!

    if (account) {
      expect(control.querySelector('[data-clarity-mask="true"]')?.textContent).toBe('프')
      expect(control.querySelector('svg')).toBeNull()
    } else {
      expect(control.textContent).toBe('로그인')
    }

    expect(header.textContent).toBe(control.textContent)
    expect(header.textContent).not.toContain(title)
    expect(header.textContent).not.toContain('로그아웃')
  }
)

it('계정 메뉴 로그아웃은 이탈 취소와 중복 요청을 막고 실패하면 오류를 표시한다', async () => {
  const result = Promise.withResolvers<HttpResponse<null>>()
  const requests: unknown[] = []

  server.use(
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account: member })),
    http.post(`${API_BASE_URL}/auth/logout`, async ({ request }) => {
      requests.push(await request.json())

      return result.promise
    })
  )
  await renderAccountBar('/', '검색')

  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="계정 메뉴"]')!
  await act(async () => trigger.click())
  const menu = document.querySelector('[role="menu"]')!
  expect(menu.querySelector('[data-clarity-mask="true"].truncate')?.textContent).toBe(
    member.displayName
  )

  const logout = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (item) => item.textContent === '로그아웃'
  )!

  const stopConfirming = registerPageExitConfirmation(() => false)

  try {
    await act(async () => logout.click())
    expect(requests).toEqual([])
    expect(logout.getAttribute('aria-disabled')).toBeNull()
  } finally {
    stopConfirming()
  }

  logout.focus()
  await act(async () => logout.click())
  expect(logout.getAttribute('aria-disabled')).toBe('true')
  await act(async () => logout.click())
  await vi.waitFor(() => expect(requests).toEqual([{ accountId: member.id }]))

  await act(async () => {
    result.resolve(HttpResponse.json(null, { status: 503 }))
  })
  await vi.waitFor(() =>
    expect(menu.querySelector('[role="alert"]')?.textContent).toBe(
      '요청을 처리하지 못했습니다. 다시 시도해 주세요.'
    )
  )
  expect(logout.getAttribute('aria-disabled')).toBeNull()
  expect(requests).toEqual([{ accountId: member.id }])

  await act(async () => trigger.click())
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

it('세 단계 경로에서 상위 두 항목 뒤에 구분자를 두고 마지막 제목만 굵게 표시한다', async () => {
  await act(async () =>
    root.render(<SitePathTrail segments={['내 모험단', '전체 보기', '그룹']} />)
  )

  expectTrail(container.firstElementChild!, ['내 모험단', '전체 보기'], '그룹')
})
