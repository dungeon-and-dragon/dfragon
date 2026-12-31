// @vitest-environment jsdom
import {
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
  RouterProvider
} from '@tanstack/react-router'
import { act, useRef } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { SiteNavigation } from './SiteNavigation'

let root: Root
let container: HTMLDivElement
let mobile: MediaQueryList

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollTo', vi.fn())
  const matchMedia = window.matchMedia.bind(window)
  mobile = Object.assign(matchMedia('(width < 768px)'), { matches: true })
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    if (query === mobile.media) {
      return mobile
    }

    return matchMedia(query)
  })
  server.use(todayGradeHandlers.grade(85))
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Frame() {
  const main = useRef<HTMLElement>(null)

  return (
    <>
      <SiteNavigation main={main} />
      <main ref={main} tabIndex={-1}>
        <a href="/">본문 링크</a>
      </main>
    </>
  )
}

async function render(path: string, browserHistory = false) {
  if (browserHistory) {
    window.history.replaceState(null, '', path)
  }

  const routeTree = createRootRoute({ component: Frame, notFoundComponent: () => null })
  const history = browserHistory
    ? createBrowserHistory()
    : createMemoryHistory({ initialEntries: [path] })

  const router = createRouter({ routeTree, history })
  root = createRoot(container)
  await act(async () =>
    root.render(
      <TestQueryClient>
        <RouterProvider router={router} />
      </TestQueryClient>
    )
  )

  return router
}

function desktopMenu(): HTMLElement {
  return container.querySelector('aside nav')!
}

function drawer(): HTMLElement {
  return document.querySelector<HTMLElement>('.site-drawer[role="dialog"]')!
}

function trigger(): HTMLButtonElement {
  return container.querySelector('button[aria-label="사이트 메뉴 열기"]')!
}

function closeButton(): HTMLButtonElement {
  return drawer().querySelector('button[aria-label="사이트 메뉴 닫기"]')!
}

async function openDrawer(): Promise<void> {
  trigger().focus()
  await act(async () => trigger().click())
  await vi.waitFor(() => expect(document.activeElement).toBe(closeButton()))
  const current = 'nav a[aria-current="page"]'
  expect(drawer().querySelector(current)?.textContent).toBe(
    desktopMenu().querySelector(current)?.textContent
  )
}

async function expectClosed(): Promise<void> {
  await vi.waitFor(() => {
    expect(document.querySelector('.drawer-panel, .drawer-backdrop')).toBeNull()
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })
}

it('탐색 트리는 공개된 경로를 분류하고 필터가 붙은 주소에서도 현재 항목을 연다', async () => {
  await render('/find?jobId=test')

  const menu = desktopMenu()
  const groups = [...menu.querySelectorAll('.site-nav-group:has(> button)')].map((group) => [
    group.querySelector('button')?.textContent,
    [...group.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')])
  ])

  expect(groups).toEqual([
    [
      '검색',
      [
        ['통합 검색', '/'],
        ['조건 검색', '/find'],
        ['멀티서치', '/lab/multisearch']
      ]
    ],
    [
      '모험단',
      [
        ['내 모험단', '/adventures'],
        ['숨은 에소찾기', '/lab/epic-souls'],
        ['마부 현황', '/lab/auction-orbs'],
        ['활동 기록', '/lab/activity']
      ]
    ],
    [
      '도구',
      [
        ['장비 시뮬레이터', '/simulator'],
        ['스킬 비교', '/skill-code'],
        ['마법부여', '/lab/enchants'],
        ['소울 결정 가격', '/soul-prices'],
        ['강화, 증폭 기댓값 계산기', '/amplify'],
        ['전문직업 계산기', '/professions']
      ]
    ],
    [
      '콘텐츠',
      [
        ['던전앤라이프', '/dungeon-life'],
        ['아카이브', '/archive']
      ]
    ]
  ])
  expect(menu.querySelector('a[aria-current="page"]')?.textContent).toBe('조건 검색')
  expect(
    menu
      .querySelector('a[aria-current="page"]')
      ?.closest('.site-nav-group')
      ?.querySelector('button[aria-expanded="true"]')?.textContent
  ).toBe('검색')
  expect(container.querySelector('.site-account-bar')!.textContent).not.toContain('조건 검색')
  expect(container.querySelector('.site-mobile-header')!.textContent).not.toContain('조건 검색')
})

it.each([
  ['/notices', '공지사항'],
  ['/blog', '블로그']
] as const)('모바일 메뉴에서 %s로 이동하면 두 메뉴에서 하단 링크가 선택된다', async (to, label) => {
  await render('/')
  await openDrawer()
  const link = drawer().querySelector<HTMLAnchorElement>(`nav a[href="${to}"]`)!
  await act(async () => link.click())
  await expectClosed()
  await openDrawer()
  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const selected = menu.querySelector('a[aria-current="page"]')
    expect(selected?.textContent).toBe(label)
    expect(selected?.closest('.site-nav-group')).toBeNull()
  }
})

it('모바일 메뉴에서 강화, 증폭 기댓값 계산기를 열면 드로어가 닫힌다', async () => {
  const router = await render('/')
  await openDrawer()
  const link = drawer().querySelector<HTMLAnchorElement>('nav a[href="/amplify"]')!
  expect(link.textContent).toBe('강화, 증폭 기댓값 계산기')

  await act(async () => link.click())
  expect(router.state.location.href).toBe('/amplify')
  await expectClosed()
})

it('스킬 비교에서 PC와 모바일 메뉴의 현재 링크가 같은 페이지를 가리킨다', async () => {
  await render('/skill-code')
  await openDrawer()

  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const selected = menu.querySelector('a[aria-current="page"]')
    expect(selected?.textContent).toBe('스킬 비교')
    expect(selected?.getAttribute('href')).toBe('/skill-code')
  }
})

it.each([
  ['/lab/epic-souls', '숨은 에소찾기'],
  ['/lab/auction-orbs', '마부 현황'],
  ['/lab/activity', '활동 기록']
] as const)('%s로 이동하면 모험단 그룹이 다시 열리고 해당 메뉴가 선택된다', async (to, label) => {
  const router = await render('/')
  await openDrawer()

  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const toggle = menu
      .querySelector('a[href="/adventures"]')!
      .closest('.site-nav-group')!
      .querySelector('button')!

    expect(toggle.textContent).toBe('모험단')
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  }

  await act(async () => router.navigate({ to }))
  await expectClosed()
  await openDrawer()

  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const selected = menu.querySelectorAll('a[aria-current="page"]')
    expect(selected).toHaveLength(1)
    expect(selected[0]?.textContent).toBe(label)
    expect(
      menu.querySelector(
        'button[aria-expanded="true"] + [data-open] > ul > li > a[aria-current="page"]'
      )
    ).toBe(selected[0])
  }

  expect(container.querySelector('.site-mobile-header')!.textContent).not.toContain(label)
})

it('그룹을 연달아 접고 펼쳐도 제목에 포커스가 남고 같은 화살표와 메뉴가 다시 열린다', async () => {
  await render('/find')
  await openDrawer()

  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const toggle = menu
      .querySelector('a[href="/simulator"]')!
      .closest('.site-nav-group')!
      .querySelector('button')!
    const arrow = toggle.querySelector('svg.motion-chevron-tree')
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!

    expect(arrow).not.toBeNull()
    expect(panel.textContent).toContain('장비 시뮬레이터')
    toggle.focus()

    for (const open of [false, true, false, true]) {
      await act(async () => toggle.click())
      expect(toggle.hasAttribute('data-panel-open')).toBe(open)
      expect(toggle.querySelector('svg')).toBe(arrow)
      expect(panel.hasAttribute('inert')).toBe(!open)
      expect(panel.hidden).toBe(!open)
      expect(document.activeElement).toBe(toggle)
    }
  }
})

it('데스크톱과 모바일의 고정 메뉴마다 장식용 아이콘이 하나씩 보인다', async () => {
  await render('/')
  await openDrawer()

  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const links = [...menu.querySelectorAll<HTMLAnchorElement>('a')]
    expect(links).toHaveLength(17)
    expect(links.map((link) => link.pathname)).toContain('/amplify')
    expect(links.slice(-2).map((link) => [link.textContent, link.pathname])).toEqual([
      ['공지사항', '/notices'],
      ['블로그', '/blog']
    ])
    for (const link of links) {
      expect(
        link.querySelectorAll('svg.site-nav-icon[aria-hidden="true"]'),
        link.textContent ?? ''
      ).toHaveLength(1)
    }
  }
})

it.each([
  '/archive',
  '/clears',
  '/clears/apocalypse?week=2026-12-10',
  '/clears/closed/nightmare',
  '/stats/jobs',
  '/stats/skills-before-after'
])('%s에서 아카이브 메뉴가 선택된다', async (path) => {
  await render(path)
  await openDrawer()

  for (const menu of [desktopMenu(), drawer().querySelector('nav')!]) {
    const selected = menu.querySelector('a[aria-current="page"]')
    expect(selected?.textContent).toBe('아카이브')
    expect(selected?.getAttribute('href')).toBe('/archive')
  }
})

it('캐릭터 상세에서는 통합 검색 메뉴를 선택하고 데스크톱 헤더에서만 검색창을 표시한다', async () => {
  await render('/c/cain/character1')

  expect(desktopMenu().querySelector('a[aria-current="page"]')?.textContent).toBe('통합 검색')
  expect(container.querySelector('.site-mobile-header')!.textContent).not.toContain('캐릭터 상세')
  expect(
    container.querySelector('.site-account-bar input[aria-label="캐릭터 이름"]')
  ).not.toBeNull()
  expect(container.querySelector('.site-mobile-header form[role="search"]')).toBeNull()
})

it.each(['/', '/?characterName=하늘&serverId=all', '/?adventureName=모험단', '/simulator/'])(
  '%s에서는 헤더에 검색창을 두지 않는다',
  async (path) => {
    await render(path)

    expect(container.querySelector('header form[role="search"]')).toBeNull()
  }
)

it('캐릭터별 장비 시뮬레이터의 헤더에서도 일반 캐릭터를 검색할 수 있다', async () => {
  await render('/c/cain/character1/simulator')

  expect(container.querySelector('.site-account-bar form[aria-label="검색"]')).not.toBeNull()
})

it.each(['.site-account-bar', '.site-mobile-header'])(
  '공유 연결 없이 멀티서치에서 %s 로고를 누르면 현재 탭에서 홈으로 이동한다',
  async (header) => {
    const router = await render('/lab/MultiSearch/?name=하늘')
    const brand = container.querySelector<HTMLAnchorElement>(`${header} .site-brand`)!

    expect(brand.getAttribute('href')).toBe('/')
    expect(brand.hasAttribute('target')).toBe(false)
    await act(async () => brand.click())
    expect(router.state.location.pathname).toBe('/')
  }
)

it('모바일 메뉴에서 멀티서치를 누르면 메뉴를 닫고 멀티서치 화면으로 이동한다', async () => {
  const router = await render('/find?jobId=test')
  await openDrawer()
  const link = drawer().querySelector<HTMLAnchorElement>('nav a[href="/lab/multisearch"]')!

  await act(async () => link.click())
  expect(router.state.location.pathname).toBe('/lab/multisearch')
  await expectClosed()
})

it('PC 메뉴에서 멀티서치를 누르면 멀티서치 화면으로 이동한다', async () => {
  const router = await render('/find')
  const link = desktopMenu().querySelector<HTMLAnchorElement>('a[href="/lab/multisearch"]')!

  await act(async () => link.click())
  expect(router.state.location.pathname).toBe('/lab/multisearch')
})

it('멀티서치의 모바일 메뉴와 사이드바 링크는 현재 탭에서 이동한다', async () => {
  const router = await render('/lab/multisearch')
  await openDrawer()
  await act(async () => drawer().querySelector<HTMLAnchorElement>('nav a[href="/find"]')!.click())
  expect(router.state.location.pathname).toBe('/find')
  expect(container.querySelector('.site-account-bar .site-brand')?.hasAttribute('target')).toBe(
    false
  )

  await act(async () => router.navigate({ to: '/lab/multisearch' }))
  await act(async () => desktopMenu().querySelector<HTMLAnchorElement>('a[href="/find"]')!.click())
  expect(router.state.location.pathname).toBe('/find')
})

it('멀티서치 헤더에서 캐릭터를 검색하면 결과를 새 탭에 열고 멀티서치에 머문다', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const router = await render('/lab/multisearch')
  const search = container.querySelector<HTMLFormElement>('.site-account-bar form[role="search"]')!
  const input = search.querySelector<HTMLInputElement>('input[type="search"]')!

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '하늘')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => search.querySelector<HTMLButtonElement>('button[type="submit"]')!.click())

  expect(open).toHaveBeenCalledWith(
    `/?characterName=${encodeURIComponent('하늘')}&serverId=all`,
    '_blank',
    'noopener,noreferrer'
  )
  expect(router.state.location.pathname).toBe('/lab/multisearch')
})

async function hydrateOpenMenu(closedBy: 'any' | undefined) {
  const history = createMemoryHistory({ initialEntries: ['/notices'] })
  const routeTree = createRootRoute()
  const router = createRouter({ routeTree, history })
  const frame = (
    <TestQueryClient>
      <RouterContextProvider router={router}>
        <Frame />
      </RouterContextProvider>
    </TestQueryClient>
  )

  container.innerHTML = renderToString(frame)
  const dialog = container.querySelector<HTMLDialogElement>('dialog.site-drawer')!

  // jsdom에는 명령 버튼과 모달 전환이 없어 hydration 전에 이미 열린 상태를 만든다.
  dialog.open = true
  Object.defineProperty(dialog, 'closedBy', { value: closedBy })
  Object.assign(dialog, {
    getAnimations: () => [],
    close() {
      dialog.open = false
    }
  })
  vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 311, 960))

  await act(async () => {
    root = hydrateRoot(container, frame)
  })
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(dialog.isConnected).toBe(true)

  return dialog
}

async function clickAt(target: HTMLElement, clientX: number, clientY: number) {
  await act(async () => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }))
  })
}

it('closedBy가 없으면 메뉴 안의 여백과 그룹 제목을 눌러도 열어 두고 바깥을 누르면 닫는다', async () => {
  const dialog = await hydrateOpenMenu(undefined)
  const group = dialog.querySelector<HTMLButtonElement>('.site-nav-heading')!

  await clickAt(dialog, 155, 951)
  await clickAt(group, 360, 300)
  expect(group.getAttribute('aria-expanded')).toBe('false')
  expect(dialog.open).toBe(true)
  expect(trigger().getAttribute('aria-expanded')).toBe('true')

  await clickAt(dialog, 311, 300)
  await expectClosed()
  expect(document.activeElement).toBe(trigger())
})

it('closedBy가 any이면 바깥 클릭만으로 메뉴를 직접 닫지 않는다', async () => {
  const dialog = await hydrateOpenMenu('any')
  await clickAt(dialog, 360, 300)
  expect(dialog.open).toBe(true)
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
})

it('모바일 드로어는 안쪽 여백을 눌러도 유지하고 바깥 클릭 때 열기 버튼으로 포커스를 돌린다', async () => {
  await render('/')
  vi.mocked(window.scrollTo).mockClear()
  await openDrawer()

  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(drawer().hasAttribute('data-open')).toBe(true)
  expect(document.activeElement).toBe(closeButton())
  expect(drawer().querySelector('nav')?.textContent).toBe(desktopMenu().textContent)

  await act(async () => drawer().click())
  expect(drawer().hasAttribute('data-open')).toBe(true)
  expect(trigger().getAttribute('aria-expanded')).toBe('true')

  const backdrop = document.querySelector<HTMLElement>('.drawer-backdrop')!
  await act(async () => {
    backdrop.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))
    backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    backdrop.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    backdrop.click()
  })
  await expectClosed()
  expect(document.activeElement).toBe(trigger())
  expect(window.scrollTo).not.toHaveBeenCalled()
})

it('같은 주소의 메뉴를 누르면 포커스를 돌리고 query가 달라지면 드로어를 닫고 본문에 포커스를 둔다', async () => {
  const router = await render('/find?jobId=test', true)
  await openDrawer()

  const link = drawer().querySelector<HTMLAnchorElement>('a[href="/find"]')!
  const newTab = new MouseEvent('click', { ctrlKey: true, bubbles: true, cancelable: true })
  await act(async () => link.dispatchEvent(newTab))
  expect(newTab.defaultPrevented).toBe(false)
  expect(drawer().hasAttribute('data-open')).toBe(true)
  expect(router.state.location.searchStr).toBe('?jobId=test')

  await act(async () => link.click())
  expect(router.state.location.href).toBe('/find')
  await expectClosed()
  expect(document.activeElement).toBe(container.querySelector('main'))

  await openDrawer()
  await act(async () => drawer().querySelector<HTMLAnchorElement>('a[href="/find"]')!.click())
  await expectClosed()
  expect(document.activeElement).toBe(trigger())
})

it('닫기 버튼으로 닫으면 열기 버튼으로 포커스를 돌리고 데스크톱 전환에서는 본문으로 옮긴다', async () => {
  await render('/')
  await openDrawer()
  await act(async () => closeButton().click())

  await expectClosed()
  expect(document.activeElement).toBe(trigger())

  await openDrawer()
  await act(async () => {
    Object.assign(mobile, { matches: false })
    mobile.dispatchEvent(new Event('change'))
  })

  await expectClosed()
  expect(document.activeElement).toBe(container.querySelector('main'))
})

it('주소 기록에서 뒤로 가면 드로어를 닫고 본문으로 포커스를 옮긴다', async () => {
  const router = await render('/')
  await act(async () => router.navigate({ to: '/find' }))
  await openDrawer()
  await act(async () => router.history.back())

  expect(router.state.location.href).toBe('/')
  await expectClosed()
  expect(document.activeElement).toBe(container.querySelector('main'))
})

it('Escape로 닫고 다시 열어도 접어 둔 그룹을 유지한다', async () => {
  await render('/')
  await openDrawer()
  const group = () => drawer().querySelector<HTMLButtonElement>('.site-nav-heading')!
  await act(async () => group().click())
  await act(async () => {
    group().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })
  await expectClosed()
  expect(document.activeElement).toBe(trigger())
  await openDrawer()
  expect(group().getAttribute('aria-expanded')).toBe('false')
})
