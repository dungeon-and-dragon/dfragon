// @vitest-environment jsdom
import { StarIcon } from '@dfragon/ui'
import { expectIcon } from '#testing/test-support/expect-icon'
import { HttpResponse, http } from 'msw'
import { RouterProvider } from '@tanstack/react-router'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import neopleOpenApiColorLogo from '#shared/assets/neople-open-api-color.png'
import { useRecentAdventureStore } from '#features/adventure-search'
import { useFavoriteCharacterStore } from '#features/favorite-character'
import {
  BrowserHostContext,
  useSearchModeStore,
  installBrowserHost,
  type AutoRoundSignal,
  type BrowserHost,
  decodeBrowserImage,
  readRaidWindowTemplates,
  readTownIndicatorTemplate,
  WEB_CAPTURE_TEXTS
} from '#features/capture-search'
import { getRouter } from './router'
import { CHARACTER_SERVER_NAMES, type CharacterCandidate, RANKING_JOBS } from '#entities/character'
import type { PublicAdventureWeekly } from '#entities/adventure-guild'
import { DUNGEON_LIFE_CATALOG_PATH } from '#pages/dungeon-life'
import { dungeonLifeFixture } from '#pages/dungeon-life/api/catalog.fixture'
import { MULTISEARCH_ONBOARDING_STORAGE_KEY, WEB_SCREEN_WATCH_TEXTS } from '#pages/multisearch'
import { API_BASE_URL as SITE_API_URL } from '#shared/api/dfragon-api'
import {
  adventureHandlers,
  publicAdventureHandlers,
  ownedCharactersUrl
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { fameRankingHandlers } from '#entities/ranking/api/fame-ranking.handlers'
import { filterVisibilityHandlers } from '#entities/ranking/api/filter-visibility.handlers'
import { auctionHandlers, compareUrl } from '#pages/lab-auction-orbs/api/auction-orbs.handlers'
import {
  EPIC_SOUL_RECOVERY_URL,
  epicSoulsHandlers
} from '#pages/lab-epic-souls/api/epic-souls.handlers'
import { labItemsHandlers } from '#pages/lab/api/lab-items.handlers'
import {
  activityRecordFixture,
  ownedActivityRecordHandlers,
  PUBLIC_ACTIVITY_URL,
  publicActivityRecordHandlers
} from '#pages/weekly/api/activity-record.handlers'
import { ADVENTURE_ACTIVITY_URL } from '#pages/weekly/api/adventure.handlers'
import { enchantOptionsHandlers } from '#pages/character-simulator/api/enchant-options.handlers'
import { simulatorStoryHandlers } from '#pages/character-simulator/api/simulation.handlers'
import { skillRatesHandlers } from '#pages/character-simulator/api/skill-rates.handlers'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { amplifyHandlers } from '#pages/amplify/api/prices.handlers'
import { soulPricesHandlers } from '#pages/home/api/soul-prices.handlers'
import { clearStatsHandlers } from '#pages/clears/api/clears.handlers'
import { nightmareRankingHandlers } from '#pages/clears/nightmare/api/nightmare-ranking.handlers'
import { patchSkillVisibilityHandler } from '#pages/stats/api/skill-patch.handlers'
import { statsSettingsHandler } from '#entities/ranking/api/stats-settings.handlers'
import { skillStatsHandlers } from '#entities/ranking/api/skill-stats.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { server } from '#testing/test-support/msw-server'
import { forestBand } from '#testing/test-support/site-posts'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'

const NO_FAME = { baseline: null, simulated: null }

vi.mock('#features/capture-search/lib/browser-png', () => ({
  decodeBrowserImage: vi.fn(),
  decodeBrowserPng: vi.fn()
}))
vi.mock('#features/capture-search/lib/screen-watch/browser-raid-templates', () => ({
  readRaidWindowTemplates: vi.fn()
}))
vi.mock('#features/capture-search/lib/screen-watch/browser-town-template', () => ({
  readTownIndicatorTemplate: vi.fn()
}))

// html, head, body를 그리는 문서 틀은 테스트 container 안에 둘 수 없어 내용과 route의 head만 그린다.
vi.mock('#app/RootDocument', async () => {
  const { HeadContent } = await import('@tanstack/react-router')

  return {
    RootDocument: ({ children }: { children: React.ReactNode }) => (
      <>
        <HeadContent />
        {children}
      </>
    )
  }
})

const API_BASE_URL = 'https://site.example.test/api'

// 브라우저 진입점(client.tsx)처럼 host를 router 위에 둔다.
function WebApp({
  host,
  router: initialRouter
}: {
  host: BrowserHost
  router?: ReturnType<typeof getRouter>
}): React.JSX.Element {
  const [router] = useState(initialRouter ?? getRouter)

  return (
    <BrowserHostContext value={host}>
      <RouterProvider router={router} />
    </BrowserHostContext>
  )
}

const pastedImage = { width: 1, height: 1, rgba: new Uint8Array([0, 0, 0, 255]) }

function pasteImage(): void {
  const event = new Event('paste', { bubbles: true })
  const file = new File([new Uint8Array([1])], 'shot.png', { type: 'image/png' })
  Object.defineProperty(event, 'clipboardData', {
    value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }] }
  })
  document.dispatchEvent(event)
}

// 공유 화면의 판정은 browser-host 테스트가 보고, 여기서는 host가 보내는 시작 신호를 직접 넣는다.
function hostWithAutoRound(): {
  watchedHost: BrowserHost
  sendAutoRound: (signal: AutoRoundSignal) => boolean
  setWatchedScreen: ReturnType<typeof vi.fn<BrowserHost['setWatchedScreen']>>
} {
  let listener: ((signal: AutoRoundSignal) => boolean) | null = null
  const setWatchedScreen = vi.fn<BrowserHost['setWatchedScreen']>()
  const watchedHost: BrowserHost = {
    ...host,
    setWatchedScreen,
    onAutoRound: (next) => {
      listener = next

      return () => {
        listener = null
      }
    }
  }

  return { watchedHost, sendAutoRound: (signal) => listener!(signal), setWatchedScreen }
}

async function captureStatus(): Promise<string | null> {
  const chip = container.querySelector('button[aria-label^="화면 공유"]')!
  const trigger = chip.parentElement!
  const openPopup = (): Element | null =>
    document.querySelector('[data-base-ui-portal] > [data-open]')

  await act(async () => {
    trigger.dispatchEvent(new MouseEvent('mouseenter'))
  })
  const popup = await vi.waitFor(() => {
    const opened = openPopup()
    if (opened === null) {
      throw new Error('Tooltip이 열리지 않았다')
    }

    return opened
  })

  const text = popup.textContent
  await act(async () => {
    trigger.dispatchEvent(new MouseEvent('mouseleave'))
  })
  await vi.waitFor(() => {
    if (openPopup() !== null) {
      throw new Error('Tooltip이 닫히지 않았다')
    }
  })

  return text
}

function seats(): HTMLTableRowElement[] {
  return [...container.querySelectorAll<HTMLTableRowElement>('tr[aria-label*="번 자리"]')]
}

function nameOf(seat: HTMLTableRowElement): string | undefined {
  return seat.querySelector<HTMLInputElement>('input[aria-label$="번 캐릭터 이름"]')?.value
}

async function shareGameWindow(): Promise<void> {
  const track = Object.assign(new EventTarget(), { label: 'Dungeon & Fighter', stop: vi.fn() })
  vi.stubGlobal('navigator', {
    mediaDevices: { getDisplayMedia: vi.fn(async () => ({ getVideoTracks: () => [track] })) }
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  onTestFinished(() => {
    track.dispatchEvent(new Event('ended'))
  })

  await clickText('section[aria-label="멀티서치 시작"] button', '화면 공유')
  await vi.waitFor(() =>
    expect(
      container.querySelector('button[aria-label="화면 공유 중지, 게임 연결됨"]')
    ).not.toBeNull()
  )
}

function siteMenu(): HTMLElement {
  return container.querySelector<HTMLElement>('aside nav[aria-label="사이트 메뉴"]')!
}

function currentMenu(): string | null {
  const desktop = [...siteMenu().querySelectorAll('a[aria-current="page"]')]
  expect(desktop.length).toBeLessThanOrEqual(1)

  const [current] = desktop

  if (current === undefined) {
    return null
  }

  return current.textContent
}

async function openMoreMenu(): Promise<void> {
  const toggle = siteMenu().querySelector<HTMLButtonElement>('button[aria-expanded="false"]')!
  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
}

function expectArchiveMenu(): void {
  const menuLinks = [...siteMenu().querySelectorAll<HTMLAnchorElement>('a[href]')]
  const paths = menuLinks.map((link) => link.pathname)
  expect(paths).toContain('/archive')

  expect(paths).not.toContain('/stats')
  expect(paths).not.toContain('/stats/jobs')
  expect(paths).not.toContain('/stats/skills-before-after')
  expect(paths).not.toContain('/clears')
  expect(container.querySelector('nav[aria-label="통계 종류"]')).toBeNull()
}

function footerLinks(): [string | null, string | null, string | null][] {
  return [...container.querySelectorAll('footer[aria-label="사이트 정보"] a')].map((link) => [
    link.textContent,
    link.getAttribute('href'),
    link.getAttribute('aria-current')
  ])
}

function footerLink(name: string): HTMLAnchorElement {
  return [
    ...container.querySelectorAll<HTMLAnchorElement>('footer[aria-label="사이트 정보"] a')
  ].find((link) => link.textContent === name)!
}

function homeLink(): HTMLAnchorElement {
  return [...container.querySelectorAll<HTMLAnchorElement>('main a')].find(
    (link) => link.textContent === '첫 화면으로'
  )!
}

async function openLabMultisearch(): Promise<void> {
  const link = siteMenu().querySelector<HTMLAnchorElement>('a[href="/lab/multisearch"]')!

  await act(async () => link.click())
  await waitForPath('/lab/multisearch')
}

async function openHome(): Promise<void> {
  const brand = container.querySelector<HTMLAnchorElement>('a[aria-label="DFragon 첫 화면"]')!
  await act(async () => brand.click())
  await waitForPath('/')
}

function expectHeaderBrandTargets(target: '' | '_blank'): void {
  for (const header of ['.site-account-bar', '.site-mobile-header']) {
    const brand = container.querySelector<HTMLAnchorElement>(`${header} .site-brand`)
    expect(brand?.getAttribute('href'), header).toBe('/')
    expect(brand?.target, header).toBe(target)
    expect(brand?.rel, header).toBe(target === '_blank' ? 'noopener noreferrer' : '')
  }
}

async function openSearchFromMenu(): Promise<void> {
  const link = siteMenu().querySelector<HTMLAnchorElement>('a[href="/"]')!
  await act(async () => link.click())
  await waitForPath('/')
}

function beforeUnloadIsBlocked(): boolean {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)

  return event.defaultPrevented
}

async function waitForPath(pathname: string): Promise<void> {
  await vi.waitFor(() => expect(window.location.pathname).toBe(pathname))
}

let root: Root
let container: HTMLDivElement
let host: BrowserHost
let requested: URL[]

function recordRequest({ request }: { request: Request }): void {
  requested.push(new URL(request.url))
}

// 화면이 확인하지 않는 조회는 실패로 돌려준다.
function failure(): HttpResponse<object> {
  return HttpResponse.json(
    { error: { code: 'INTERNAL_SERVER_ERROR', message: '받지 못했습니다.' } },
    { status: 500 }
  )
}

function requestedPaths(pathname: string): URL[] {
  return requested.filter((url) => url.pathname === new URL(`${SITE_API_URL}${pathname}`).pathname)
}

// host는 페이지당 한 번 설치하고 문서 listener를 해제하지 않으므로 테스트도 한 번만 설치한다.
beforeAll(() => {
  host = installBrowserHost(API_BASE_URL)
})

beforeEach(() => {
  window.history.replaceState(null, '', '/lab/multisearch')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // 라우터는 화면을 옮길 때 창 스크롤을 처음으로 돌리는데 jsdom에는 scrollTo가 없다.
  vi.stubGlobal('scrollTo', vi.fn())
  vi.mocked(decodeBrowserImage).mockResolvedValue(pastedImage)
  vi.mocked(readTownIndicatorTemplate).mockResolvedValue(pastedImage)
  vi.mocked(readRaidWindowTemplates).mockRejectedValue(new Error('no templates'))
  requested = []
  server.events.on('request:start', recordRequest)
  server.use(
    todayGradeHandlers.grade(85),
    http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account: null })),
    fameRankingHandlers.empty,
    filterVisibilityHandlers.choices([]),
    soulPricesHandlers.prices,
    oathCatalogHandlers.notUploaded
  )
  localStorage.clear()
  // 기존 멀티서치 라우터 시나리오는 온보딩을 이미 닫은 상태에서 화면 상호작용을 검증한다.
  localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  server.events.removeListener('request:start', recordRequest)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  useSearchModeStore.setState({ searchMode: 'party' })
  localStorage.clear()
})

it('브라우저 host만으로 사이트 메뉴의 오늘의 등급과 파티 표의 네 자리 행을 그린다', async () => {
  await act(async () => root.render(<WebApp host={host} />))

  const gradeLabel = '오늘의 등급 85퍼센트, 언커먼'
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === '(width < 768px)' })
  )
  await act(async () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="사이트 메뉴 열기"]')!.click()
  )
  for (const menu of [siteMenu(), document.querySelector('.site-drawer nav')!]) {
    await vi.waitFor(() =>
      expect(
        menu.lastElementChild?.querySelector(`[aria-label="${gradeLabel}"]`)?.textContent
      ).toBe('85%')
    )
  }
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('.site-drawer [aria-label="사이트 메뉴 닫기"]')!
      .click()
  )
  expect(container.querySelector('header [aria-label^="오늘의 등급"]')).toBeNull()
  expect(container.querySelector('section[aria-label="멀티서치 시작"]')).not.toBeNull()
  await act(async () => pasteImage())
  await vi.waitFor(() => expect(seats()).toHaveLength(4))
  expect(requested.map(String)).toContain(`${SITE_API_URL}/items/today-grade`)
})

it('페이지 각주는 푸터에 표시하고 각주가 없는 화면으로 이동하면 비운다', async () => {
  server.use(labItemsHandlers.items, ...enchantOptionsHandlers.options())
  window.history.replaceState(null, '', '/lab/enchants')
  await act(async () => root.render(<WebApp host={host} />))

  const note = container.querySelector('footer .site-footer-details')!
  await vi.waitFor(() => expect(note.textContent).toContain('마지막 업데이트'))
  expect(note.querySelector('time')?.dateTime).toBeTruthy()

  await act(async () => footerLink('이용약관').click())

  await waitForPath('/terms')
  expect(note.textContent).toBe('')
})

it('멀티서치는 검색 분류의 지금 메뉴로 표시되고 본문에는 게임 바와 표를 둔다', async () => {
  await act(async () => root.render(<WebApp host={host} />))

  const header = container.querySelector('header.site-account-bar')!
  const brand = header.querySelector('a[aria-label="DFragon 첫 화면"]')!
  expect(brand.getAttribute('href')).toBe('/')
  expect(brand.querySelector('img[alt=""]')?.getAttribute('src')).toBe('/icons/dfragon-logo.svg')
  expect(header.textContent).not.toContain('멀티서치')
  expect(siteMenu().closest('aside')?.querySelector('a[aria-label="DFragon 첫 화면"]')).toBeNull()
  expect(currentMenu()).toBe('멀티서치')
  expect(
    siteMenu().querySelector('.site-nav-group:has(a[aria-current="page"]) > h2')?.textContent
  ).toBe('검색')

  const main = container.querySelector('main')!
  expect(main.querySelector('nav[aria-label="실험실 종류"]')).toBeNull()
  const tabs = main.querySelector('[role="tablist"][aria-label="화면"]')!
  const boardTitle = main.querySelector('h1')!
  expect(boardTitle.textContent).toBe('파티')
  expect(tabs.compareDocumentPosition(boardTitle) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
  expect(main.querySelector('section[aria-label="멀티서치 시작"]')).not.toBeNull()
  await shareGameWindow()
  expect(seats()).toHaveLength(4)
})

it('푸터에서 공지사항을 열면 빈 소식 목록과 분류 탭을 보여 준다', async () => {
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))
  await act(async () => footerLink('공지사항').click())
  await waitForPath('/notices')
  await vi.waitFor(() => expect(container.querySelector('main [role="tabpanel"]')).not.toBeNull())

  const main = container.querySelector('main')!
  const tabs = [...main.querySelectorAll<HTMLButtonElement>('button[role="tab"]')]

  expect(currentMenu()).toBeNull()
  expect(footerLink('공지사항').getAttribute('aria-current')).toBe('page')
  expect(main.querySelector('h1')?.textContent).toBe('공지사항')
  expect(main.querySelector('[role="tabpanel"]')?.textContent).toBe('아직 등록된 소식이 없습니다.')
  expect(tabs.map((tab) => tab.textContent)).toEqual(['전체', '도구', '블로그', '통계', '업데이트'])
  expect(siteMenu().querySelector('a[href="/blog/forest-band"]')).toBeNull()
  expect(mainSearchBox()).toBeNull()
  expect(siteMenu().querySelector('a[href="/"]')?.textContent).toBe('통합 검색')
  expect(siteMenu().querySelector('a[href="/soul-prices"]')?.textContent).toBe('소울 결정 가격')
  expect(searchRequests()).toEqual([])
  expect(requestedPaths('/items/soul-prices')).toEqual([])

  await act(async () => tabs[3].click())
  expect(window.location.pathname).toBe('/notices')
  expect(new URLSearchParams(window.location.search).get('category')).toBe('stats')
  expect(tabs[3].getAttribute('aria-selected')).toBe('true')
  expect(main.querySelector('[role="tabpanel"]')?.textContent).toBe('아직 등록된 소식이 없습니다.')
})

it.each([
  ['/blog', '.blog-index'],
  ['/blog/reading', '.blog-rail'],
  ['/notices', '[role="tabpanel"]']
])('탭으로 돌아오면 %s의 목록에 글 숨김, 제목 수정과 재공개를 반영한다', async (path, selector) => {
  const reading = { ...forestBand, slug: 'reading', title: '읽는 글', analysisKey: null }
  const article = { ...reading, hasBody: true }
  const other = { ...article, slug: 'another', title: '숨길 글' }
  let posts = [article, other]

  server.use(
    http.get(`${SITE_API_URL}/site-posts`, () => HttpResponse.json({ posts })),
    http.get(`${SITE_API_URL}/site-posts/blog/reading`, () =>
      HttpResponse.json({ ...reading, bodyMarkdown: '본문' })
    )
  )

  function links(scope: Element) {
    return [...scope.querySelectorAll('a[href^="/blog/"]')].map((link) => [
      link.getAttribute('href'),
      (link.querySelector('strong') ?? link).textContent
    ])
  }

  async function checkLists(expected: string[][]) {
    await vi.waitFor(() => {
      expect(links(siteMenu())).toEqual([])

      const list = container.querySelector('main ' + selector)!
      expect(links(list)).toEqual(expected)

      if (path === '/notices') {
        const tabs = [...container.querySelectorAll('main [role="tab"]')]
        const count = expected.length || ''
        expect(tabs.map((tab) => tab.textContent)).toEqual([
          '전체' + count,
          '도구',
          '블로그' + count,
          '통계',
          '업데이트'
        ])
      }
    })
  }

  async function returnToTab() {
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
    })
  }

  window.history.replaceState(null, '', path)
  await act(async () => root.render(<WebApp host={host} />))
  await checkLists([
    ['/blog/reading', '읽는 글'],
    ['/blog/another', '숨길 글']
  ])

  posts = [{ ...article, title: '고친 글' }]
  await returnToTab()
  await checkLists([['/blog/reading', '고친 글']])

  posts = []
  await returnToTab()
  await checkLists([])

  posts = [other]
  await returnToTab()
  await checkLists([['/blog/another', '숨길 글']])
})

it('공지사항에서 블로그 탭으로 이동하면 숨긴 글을 목록과 탭 개수에서 뺀다', async () => {
  const article = { ...forestBand, hasBody: true }
  const other = { ...article, slug: 'another', title: '다른 글', analysisKey: null }
  let posts = [article, other]

  function feedState() {
    const tabs = [...container.querySelectorAll('main [role="tab"]')]
    const listed = [...container.querySelectorAll('main [role="tabpanel"] h2 a')]
    const labels = tabs.map((tab) => tab.textContent)
    const titles = listed.map((link) => link.textContent)

    return { titles, labels }
  }

  server.use(http.get(`${SITE_API_URL}/site-posts`, () => HttpResponse.json({ posts })))
  window.history.replaceState(null, '', '/notices')
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() =>
    expect(feedState()).toEqual({
      titles: [article.title, other.title],
      labels: ['전체2', '도구', '블로그2', '통계', '업데이트']
    })
  )

  posts = [other]
  await clickText('main [role="tab"]', '블로그2')

  expect(window.location.pathname).toBe('/notices')
  expect(new URLSearchParams(window.location.search).get('category')).toBe('blog')
  await vi.waitFor(() =>
    expect(feedState()).toEqual({
      titles: [other.title],
      labels: ['전체1', '도구', '블로그1', '통계', '업데이트']
    })
  )
})

it.each(['/notices?category=unknown', '/notices?category=blog&category=tool'])(
  '지원하지 않는 소식 분류가 있는 주소 %s는 전체 탭으로 연다',
  async (path) => {
    window.history.replaceState(null, '', path)
    await act(async () => root.render(<WebApp host={host} />))
    await vi.waitFor(() => expect(container.querySelector('main [role="tabpanel"]')).not.toBeNull())

    const main = container.querySelector('main')!
    expect(main.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('전체')
    expect(main.querySelector('[role="tabpanel"]')?.textContent).toBe(
      '아직 등록된 소식이 없습니다.'
    )
  }
)

it('없는 주소는 전역 바 아래에 열려던 주소, 안내, 첫 화면 링크만 두고 링크를 누르면 메인 화면으로 간다', async () => {
  window.history.replaceState(null, '', '/guide?from=1')
  await act(async () => root.render(<WebApp host={host} />))

  const main = container.querySelector('main')!
  expect(main.querySelector('h1')?.textContent).toBe('없는 주소입니다.')
  expect(main.querySelector('p')?.textContent).toBe(`${window.location.host}/guide?from=1`)
  expect(homeLink().getAttribute('href')).toBe('/')
  expect(currentMenu()).toBeNull()
  expect(container.querySelector('[role="tablist"]')).toBeNull()
  expect(container.querySelector('button[aria-label^="화면 공유"]')).toBeNull()
  expect(seats()).toHaveLength(0)

  await act(async () => homeLink().click())

  await waitForPath('/')
  expect(mainSearchBox()).not.toBeNull()
  expect(currentMenu()).toBe('통합 검색')
  expect(container.querySelector('header form[role="search"]')).toBeNull()
})

it.each([
  ['/terms', '이용약관'],
  ['/privacy', '개인정보처리방침']
])('%s를 직접 열면 %s 제목 줄을 그리고 전역 메뉴에는 현재 항목이 없다', async (path, title) => {
  window.history.replaceState(null, '', path)
  await act(async () => root.render(<WebApp host={host} />))

  const main = container.querySelector('main')!
  const article = main.querySelector('article')!
  const heading = article.querySelector('h1')!
  expect(heading.textContent).toBe(title)
  expect(article.getAttribute('aria-labelledby')).toBe(heading.id)
  expect(currentMenu()).toBeNull()
})

it('개인정보처리방침에 계정별 장비 시뮬레이터 프리셋의 저장 항목과 삭제 시점을 표시한다', async () => {
  window.history.replaceState(null, '', '/privacy')
  await act(async () => root.render(<WebApp host={host} />))

  const heading = [...container.querySelectorAll('article h2')].find(
    (element) => element.textContent === '장비 시뮬레이터 프리셋'
  )
  const facts = heading?.closest('section')?.querySelector('dl')?.textContent
  expect(facts).toContain(
    '캐릭터별 1~3번 슬롯에 저장한 시뮬레이터 변경 내역(장비, 서약, 아바타, 스위칭, 공유 주소에서 불러온 스킬 설정)과 별명(선택)'
  )
  expect(facts).toContain('로그인한 계정별')
  expect(facts).toContain('계정을 삭제하면 저장한 프리셋도 함께 삭제합니다.')
})

it('본문 뒤 푸터에 공지사항, 블로그, 약관, 문의 채널, DFragon과 Neople 로고를 표시한다', async () => {
  await act(async () => root.render(<WebApp host={host} />))

  const main = container.querySelector('main')!
  const footer = container.querySelector('footer[aria-label="사이트 정보"]')!
  const brand = footer.querySelector('a[aria-label="DFragon 첫 화면"]')!
  const neopleLink = footer.querySelector('a[href="https://developers.neople.co.kr"]')!
  expect(main.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
  expect(container.querySelectorAll('footer[aria-label="사이트 정보"]')).toHaveLength(1)
  expect(footer.closest('.site-workspace')).toBeNull()
  expect(footer.querySelector('button[aria-label="맨 위로"]')).toBeNull()
  expect(brand.getAttribute('href')).toBe('/')
  expect(brand.querySelector('img[alt=""]')?.getAttribute('src')).toBe('/icons/dfragon-logo.svg')
  expect(footer.textContent).toContain('던전앤파이터에 관한 모든 저작권은 Neople에 있습니다.')
  expect(neopleLink.getAttribute('target')).toBe('_blank')
  expect(
    [...neopleLink.querySelectorAll('img')].map((logo) => [
      logo.getAttribute('src'),
      logo.getAttribute('alt')
    ])
  ).toEqual([[neopleOpenApiColorLogo, 'Neople 오픈 API']])
  expect(footerLinks()).toEqual([
    ['공지사항', '/notices', null],
    ['블로그', '/blog', null],
    ['이용약관', '/terms', null],
    ['개인정보처리방침', '/privacy', null],
    ['카카오톡 문의', 'https://pf.kakao.com/_HXtkX/chat', null],
    ['me@dfragon.com', 'mailto:me@dfragon.com', null],
    ['', '/', null],
    ['', 'https://developers.neople.co.kr', null]
  ])
  expect(footerLink('카카오톡 문의').target).toBe('_blank')
})

it('PC에서는 문의하기로 카카오톡 채널을 열고 모바일에서는 푸터 링크만 남긴다', async () => {
  const matchMedia = window.matchMedia.bind(window)
  const desktop = Object.assign(matchMedia('(width >= 768px)'), { matches: true })

  vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
    if (query === desktop.media) {
      return desktop
    }

    return matchMedia(query)
  })

  await act(async () => root.render(<WebApp host={host} />))
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="문의하기"]')!

  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  await act(async () => trigger.click())

  const popup = document.getElementById(trigger.getAttribute('aria-controls')!)!
  const links = popup.querySelectorAll('a')

  expect(links).toHaveLength(1)
  expect(links[0].textContent).toContain('카카오톡 채널 문의')
  expect(links[0].href).toBe('https://pf.kakao.com/_HXtkX/chat')
  expect(links[0].target).toBe('_blank')

  await act(async () => {
    desktop.matches = false
    desktop.dispatchEvent(new Event('change'))
  })

  expect(trigger.isConnected).toBe(false)
  expect(popup.isConnected).toBe(false)
  expect(footerLink('카카오톡 문의').href).toBe('https://pf.kakao.com/_HXtkX/chat')
  expect(footerLink('me@dfragon.com').href).toBe('mailto:me@dfragon.com')
})

it('첫 화면에서 푸터의 약관 링크를 누르면 그 화면으로 가고 지금 화면의 링크만 현재 위치로 알린다', async () => {
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))

  await act(async () => footerLink('이용약관').click())

  await waitForPath('/terms')
  expect(container.querySelector('main h1')?.textContent).toBe('이용약관')
  expect(footerLinks().slice(2, 4)).toEqual([
    ['이용약관', '/terms', 'page'],
    ['개인정보처리방침', '/privacy', null]
  ])

  await act(async () => footerLink('개인정보처리방침').click())

  await waitForPath('/privacy')
  expect(container.querySelector('main h1')?.textContent).toBe('개인정보처리방침')
  expect(footerLinks().slice(2, 4)).toEqual([
    ['이용약관', '/terms', null],
    ['개인정보처리방침', '/privacy', 'page']
  ])
})

it('검색 주소에서 초기화를 누르면 query와 목록을 지우고 귀검사(남)를 고른 채 둔다', async () => {
  server.use(
    http.get(`${SITE_API_URL}/stats/sets`, failure),
    http.get(`${SITE_API_URL}/stats/items`, failure),
    skillStatsHandlers.failure,
    ...skillWindowHandlers([])
  )
  const [job] = RANKING_JOBS
  window.history.replaceState(
    null,
    '',
    `/find?jobId=${job!.jobId}&jobGrowId=${job!.grows[0]!.jobGrowId}&oathSetId=16204&itemIds=synthetic-weapon&sort=buffScore&scoreFrom=1300000&scoreTo=1400000`
  )
  await act(async () => root.render(<WebApp host={host} />))

  const reset = await vi.waitFor(() => {
    const button = [...container.querySelectorAll<HTMLButtonElement>('main button')].find(
      (candidate) => candidate.textContent === '초기화'
    )
    expect(button?.disabled).toBe(false)

    return button!
  })
  await vi.waitFor(() =>
    expect(container.querySelector('main section[aria-label$="검색 결과"]')).not.toBeNull()
  )
  expect(pressedChip('검색 기준')).toBe('점수')

  function rangeValues(): string[] {
    return [...container.querySelectorAll<HTMLInputElement>('main input[inputmode="numeric"]')].map(
      (input) => input.value
    )
  }

  expect(rangeValues()).toEqual(['1,300,000', '1,400,000'])
  await vi.waitFor(() =>
    expect(requestedPaths('/rankings/fame').map((url) => url.searchParams.get('sort'))).toEqual([
      'buffScore'
    ])
  )
  const rankingRequestCount = requestedPaths('/rankings/fame').length
  await act(async () => reset.click())

  await vi.waitFor(() => expect(window.location.search).toBe(''))
  expect(window.location.pathname).toBe('/find')
  expect(container.querySelector('main section[aria-label$="검색 결과"]')).toBeNull()
  expect(requestedPaths('/rankings/fame')).toHaveLength(rankingRequestCount)
  expect(
    [...container.querySelectorAll<HTMLButtonElement>('main button')]
      .filter((button) => ['확인', '초기화'].includes(button.textContent ?? ''))
      .map((button) => [button.textContent, button.disabled])
  ).toEqual([
    ['초기화', true],
    ['확인', false]
  ])
  expect(
    [...container.querySelectorAll('main button[data-pressed]')].map((chip) => chip.textContent)
  ).toEqual(['귀검사(남)', '명성'])
  expect(
    [...container.querySelectorAll('main h2')].map((heading) => heading.textContent)
  ).toContain('전직')
  expect(rangeValues()).toEqual(['', ''])
})

it('직업 필터가 붙은 검색 주소에서도 사이트 메뉴에서 조건 검색을 지금 화면으로 표시한다', async () => {
  server.use(
    http.get(`${SITE_API_URL}/stats/sets`, failure),
    http.get(`${SITE_API_URL}/stats/items`, failure)
  )
  window.history.replaceState(null, '', `/find?jobId=${RANKING_JOBS[0]!.jobId}`)
  await act(async () => root.render(<WebApp host={host} />))

  expect(currentMenu()).toBe('조건 검색')
})

const DETAIL_PATH = '/c/prey/buffer-1'

// 캐릭터 상세는 host가 아니라 화면의 hook이 사이트 origin의 /api로 요청한다.
const DETAIL_URL = `${SITE_API_URL}/characters/prey/buffer-1`

function serveDetail(): void {
  server.use(
    http.get(DETAIL_URL, () => {
      const lastSuccessfulFetchAt = new Date().toISOString()

      return HttpResponse.json({
        character: {
          serverId: 'prey',
          characterId: 'buffer-1',
          characterName: '하늘',
          fame: 126965
        },
        freshness: { lastSuccessfulFetchAt },
        card: { role: 'buffer', score: null }
      })
    })
  )
}

function detailRequests(): number {
  return requested.filter((url) => url.pathname.includes('/characters/prey/')).length
}

function selectedTab(): string | null | undefined {
  return container.querySelector('[role="tab"][aria-selected="true"]')?.textContent
}

it('캐릭터 주소를 직접 열면 주소의 tab으로 요약과 탭을 그리고, 탭을 바꾸면 다시 조회하지 않고 지금 기록의 tab만 바꾼다', async () => {
  serveDetail()
  window.history.replaceState(null, '', `${DETAIL_PATH}?tab=skill`)
  const historyLength = window.history.length
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('하늘'))
  expect(selectedTab()).toBe('스킬')
  // 브라우저에서는 loader가 상세를 기다리지 않으므로, 받은 뒤에 제목이 캐릭터 이름으로 바뀐다.
  await vi.waitFor(() => expect(document.title).toBe('하늘 - DFragon 디프래곤'))
  expect(currentMenu()).toBe('통합 검색')

  const statusTab = [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (tab) => tab.textContent === '스탯'
  )!
  await act(async () => statusTab.click())

  await vi.waitFor(() => expect(window.location.search).toBe('?tab=status'))
  expect(selectedTab()).toBe('스탯')
  expect(window.history.length).toBe(historyLength)
  expect(detailRequests()).toBe(1)
})

it('장비 시뮬레이터 주소를 열면 캐릭터 요약 아래 시뮬레이터 탭과 사이트 메뉴를 선택한다', async () => {
  serveDetail()
  server.use(
    http.post(`${DETAIL_URL}/simulation`, () =>
      HttpResponse.json({ baseline: null, simulated: null, fame: NO_FAME })
    ),
    ...enchantOptionsHandlers.options()
  )
  window.history.replaceState(null, '', `${DETAIL_PATH}/simulator`)
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(selectedTab()).toBe('장비 시뮬레이터'))
  expect([...container.querySelectorAll('main h1')].map((title) => title.textContent)).toEqual([
    '하늘'
  ])
  expect(container.querySelector('[role="tabpanel"]')?.textContent).not.toContain('초기화')
  expect(
    container.querySelector('[role="tablist"]')?.parentElement?.parentElement?.textContent
  ).toContain('초기화')
  expect(container.querySelector('[role="tabpanel"]')?.textContent).not.toContain('장비 점수')
  expect(document.title).toBe('장비 시뮬레이터 - DFragon 디프래곤')
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
  expect(document.querySelector('link[rel="canonical"]')).toBeNull()
  expect(document.querySelector('script[type="application/ld+json"]')).toBeNull()
  expect(currentMenu()).toBe('장비 시뮬레이터')
})

function characterTab(label: string): HTMLElement {
  return [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (tab) => tab.textContent === label
  )!
}

it('장비 시뮬레이터 탭에서 장비를 바꾸고 공유 주소를 다시 열어 초기화한 뒤 상세 탭으로 돌아간다', async () => {
  const dealer = characterDetailFixture('dealer')
  const detail = { ...dealer, character: { ...dealer.character, fame: 136_647 } }
  const { serverId, characterId } = detail.character
  const path = `/c/${serverId}/${characterId}`
  server.use(...simulatorStoryHandlers.calculated(detail), ...skillWindowHandlers([]))
  window.history.replaceState(null, '', `${path}?tab=status`)
  const historyLength = window.history.length
  async function resolveExit(label: string) {
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('편집 중인 내용이 모두 사라집니다.')
    const button = [...dialog!.querySelectorAll('button')].find(
      (item) => item.textContent === label
    )
    expect(button).toBeDefined()
    await act(async () => button!.click())
  }
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(selectedTab()).toBe('스탯'))
  expect(requested.some((url) => url.pathname.endsWith('/simulation'))).toBe(false)
  const summary = () => container.querySelector('[aria-label="캐릭터 요약"]')!
  const wornStats = summary().textContent
  const simulator = characterTab('장비 시뮬레이터')
  await act(async () => {
    simulator.focus()
    simulator.click()
  })
  await waitForPath(`${path}/simulator`)
  expect(window.location.search).toBe('')
  expect(selectedTab()).toBe('장비 시뮬레이터')
  expect(document.activeElement).toBe(simulator)
  expect(document.querySelector('link[rel="canonical"]')).toBeNull()
  expect(document.querySelector('script[type="application/ld+json"]')).toBeNull()
  const weaponReinforce = () =>
    container.querySelector<HTMLInputElement>('[aria-label="무기 수치"]')?.value

  expect(weaponReinforce()).toBe('+10')
  const increase = container.querySelector<HTMLButtonElement>('[aria-label="무기 수치 올리기"]')!
  await act(async () => increase.click())
  const changesSearchPattern = /^\?changes=.+/
  await vi.waitFor(() => expect(window.location.search).toMatch(changesSearchPattern))
  expect(weaponReinforce()).toBe('+11')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(beforeUnloadIsBlocked()).toBe(true)
  await act(async () => characterTab('스탯').click())
  await resolveExit('취소')
  expect(window.location.pathname).toBe(`${path}/simulator`)
  expect(weaponReinforce()).toBe('+11')
  await vi.waitFor(() => expect(summary().textContent).toContain('장비 점수1,744,152+3,100'))
  expect(summary().textContent).toContain('명성139,747+3,100')
  expect(container.querySelectorAll('[aria-label="장비 점수"]')).toHaveLength(1)
  const sharedUrl = window.location.href
  expect(
    requested.filter((url) => url.pathname.endsWith(`/characters/${serverId}/${characterId}`))
  ).toHaveLength(1)
  await act(async () => root.render(null))
  window.history.replaceState(null, '', sharedUrl)
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(selectedTab()).toBe('장비 시뮬레이터'))
  await act(async () => characterTab('스탯').click())
  await resolveExit('이동')
  await waitForPath(path)
  expect(window.location.search).toBe('?tab=status')
  expect(summary().textContent).toBe(wornStats)
  await act(async () => characterTab('장비 시뮬레이터').click())
  await waitForPath(`${path}/simulator`)
  expect(window.location.href).toBe(sharedUrl)
  expect(weaponReinforce()).toBe('+11')
  const reset = [...container.querySelectorAll<HTMLButtonElement>('main button')].find(
    (button) => button.textContent === '초기화'
  )!

  expect(reset.disabled).toBe(false)
  expect(weaponReinforce()).toBe('+11')
  await act(async () => reset.click())
  await vi.waitFor(() => expect(window.location.search).toBe(''))
  expect(reset.disabled).toBe(true)
  expect(beforeUnloadIsBlocked()).toBe(false)
  expect(weaponReinforce()).toBe('+10')
  await act(async () => characterTab('스탯').click())
  await waitForPath(path)
  expect(window.location.search).toBe('?tab=status')
  expect(selectedTab()).toBe('스탯')
  expect(currentMenu()).toBe('통합 검색')
  expect(document.querySelector('meta[name="robots"]')).toBeNull()
  expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
    `https://dfragon.com${path}`
  )
  await act(async () => characterTab('장비 시뮬레이터').click())
  await waitForPath(`${path}/simulator`)
  expect(window.location.search).toBe('')
  expect(weaponReinforce()).toBe('+10')
  expect(window.history.length).toBe(historyLength)
})

it('장비 시뮬레이터에서 캐릭터를 갱신하면 같은 장비도 새 상세로 다시 계산한다', async () => {
  const dealer = characterDetailFixture('dealer')
  const lastSuccessfulFetchAt = new Date(Date.now() - 120_000).toISOString()
  const detail = { ...dealer, freshness: { lastSuccessfulFetchAt } }
  const { serverId, characterId } = detail.character
  const url = `${SITE_API_URL}/characters/${serverId}/${characterId}`
  let refreshed = false
  server.use(
    http.post(`${url}/refresh`, () => {
      refreshed = true
      const refreshedAt = new Date().toISOString()

      return HttpResponse.json({
        ...detail,
        freshness: { lastSuccessfulFetchAt: refreshedAt }
      })
    }),
    http.post(`${url}/simulation`, () => {
      const fame = refreshed ? 51_000 : 50_000

      return HttpResponse.json({
        baseline: null,
        simulated: null,
        fame: { baseline: fame, simulated: fame }
      })
    }),
    ...simulatorStoryHandlers.calculated(detail),
    ...skillWindowHandlers([])
  )
  window.history.replaceState(null, '', `/c/${serverId}/${characterId}/simulator`)
  await act(async () => root.render(<WebApp host={host} />))

  const summary = () => container.querySelector('[aria-label="캐릭터 요약"]')?.textContent
  await vi.waitFor(() => expect(summary()).toContain('명성50,000'))
  await clickText('main button', '갱신')
  await vi.waitFor(() => expect(summary()).toContain('명성51,000'))
})

it('갱신 후 강화할 수 없게 된 장비의 변경을 편집기와 공유 주소에서 함께 지운다', async () => {
  const dealer = characterDetailFixture('dealer')
  const detail = {
    ...dealer,
    freshness: { lastSuccessfulFetchAt: new Date(Date.now() - 120_000).toISOString() }
  }
  const { serverId, characterId } = detail.character
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'WEAPON' ? { ...item, itemAvailableLevel: 110 } : item
  )
  server.use(
    http.post(`${SITE_API_URL}/characters/${serverId}/${characterId}/refresh`, () =>
      HttpResponse.json({
        ...detail,
        equipment: { ...detail.equipment, equipment },
        freshness: { lastSuccessfulFetchAt: new Date().toISOString() }
      })
    ),
    ...simulatorStoryHandlers.calculated(detail),
    ...skillWindowHandlers([])
  )
  window.history.replaceState(null, '', `/c/${serverId}/${characterId}/simulator`)
  await act(async () => root.render(<WebApp host={host} />))
  const field = () => container.querySelector<HTMLInputElement>('[aria-label="무기 수치"]')
  await vi.waitFor(() => expect(field()?.value).toBe('+10'))
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[aria-label="무기 수치 올리기"]')!.click()
  )
  await vi.waitFor(() =>
    expect(new URLSearchParams(window.location.search).has('changes')).toBe(true)
  )
  expect(field()?.value).toBe('+11')
  await clickText('main button', '갱신')
  await vi.waitFor(() => expect(field()?.disabled).toBe(true))
  expect(field()?.value).toBe('+10')
  await vi.waitFor(() => expect(window.location.search).toBe(''))
})

it('스킬 퍼쿨 주소를 직접 열면 스킬 퍼쿨 화면을 그린다', async () => {
  const detail = characterDetailFixture('dealer')
  const { serverId, characterId } = detail.character
  server.use(...skillRatesHandlers.table(detail))
  window.history.replaceState(null, '', `/c/${serverId}/${characterId}/skill-rates`)
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('스킬 퍼쿨'))
  await vi.waitFor(() => {
    const panel = [...container.querySelectorAll('main section')].find(
      (section) => section.querySelector('h2')?.textContent === '스킬 퍼쿨'
    )
    expect(panel?.querySelectorAll('tbody tr')).toHaveLength(3)
  })
  expect(document.title).toBe('스킬 퍼쿨 - DFragon 디프래곤')
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
})

it('던전앤라이프 주소를 열면 옷 탭과 첫 옷 상세를 그리고 사이트 메뉴가 선택된다', async () => {
  server.use(http.get(DUNGEON_LIFE_CATALOG_PATH, () => HttpResponse.json(dungeonLifeFixture)))
  window.history.replaceState(null, '', '/dungeon-life')

  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => {
    expect(container.querySelector('main [role="tab"][aria-selected="true"]')?.textContent).toBe(
      '옷'
    )
    expect(container.querySelector('main [aria-label="아이템 상세"] h2')?.textContent).toBe(
      '별빛 망토'
    )
  })
  expect(document.title).toBe('던전앤라이프 - DFragon 디프래곤')
  expect(currentMenu()).toBe('던전앤라이프')
  expect(container.querySelector('.site-account-bar')!.textContent).not.toContain('던전앤라이프')
  expect(container.querySelector('.site-mobile-header')!.textContent).not.toContain('던전앤라이프')
})

it('실험실 주소는 기록을 늘리지 않고 마법부여 주소로 바꾸고, 사이트 메뉴에서 마법부여를 지금 항목으로 둔다', async () => {
  server.use(labItemsHandlers.items, ...enchantOptionsHandlers.options())
  window.history.replaceState(null, '', '/lab')
  const historyLength = window.history.length
  await act(async () => root.render(<WebApp host={host} />))

  await waitForPath('/lab/enchants')
  expect(window.history.length).toBe(historyLength)
  expect(document.title).toBe('마법부여 - DFragon 디프래곤')
  await vi.waitFor(() =>
    expect(
      container.querySelector('main section[aria-label="장비 마법부여"] button')
    ).not.toBeNull()
  )
  expect(currentMenu()).toBe('마법부여')
})

it('숨은 에소찾기 주소는 펼쳐진 더보기에서 현재 메뉴가 되고 제목은 숨은 에소찾기다', async () => {
  window.history.replaceState(null, '', '/lab/epic-souls')
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(document.title).toBe('숨은 에소찾기 - DFragon 디프래곤'))
  expect(currentMenu()).toBe('숨은 에소찾기')
  const toggle = siteMenu().querySelector('button[aria-controls]')!
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!
  expect(panel.querySelector('a[aria-current="page"]')?.textContent).toBe('숨은 에소찾기')
  await vi.waitFor(() => expect(mainSearchBox()?.getAttribute('aria-label')).toBe('모험단 검색'))
})

it('사이트 메뉴에서 마부 현황을 열면 모험단 검색을 표시하고 뒤로 가면 숨은 에소찾기로 돌아온다', async () => {
  window.history.replaceState(null, '', '/lab/epic-souls')
  await act(async () => root.render(<WebApp host={host} />))
  const link = siteMenu().querySelector<HTMLAnchorElement>('a[href="/lab/auction-orbs"]')!
  await act(async () => link.click())
  await waitForPath('/lab/auction-orbs')
  await vi.waitFor(() => expect(document.title).toBe('마부 현황 - DFragon 디프래곤'))
  await vi.waitFor(() => expect(mainSearchBox()?.getAttribute('aria-label')).toBe('모험단 검색'))
  expect(container.querySelector('main h1')).toBeNull()
  expect(currentMenu()).toBe('마부 현황')
  await act(async () => window.history.back())
  await waitForPath('/lab/epic-souls')
  expect(currentMenu()).toBe('숨은 에소찾기')
})

it('활동 기록은 URL의 모험단명을 우선하고 시즌 변경과 같은 이름의 재검색에 공개 집계만 받는다', async () => {
  const pending = Promise.withResolvers<void>()
  const activityUrl = '/public/adventures/31/activity'
  server.use(
    http.get(PUBLIC_ACTIVITY_URL, async ({ request }) => {
      const season = Number(new URL(request.url).searchParams.get('season'))
      if (season === 10) {
        await pending.promise
      }

      return HttpResponse.json(activityRecordFixture(season))
    }),
    ...publicActivityRecordHandlers,
    ...auctionHandlers
  )
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단2')

  try {
    await openAccountPath('/lab/activity?adventureName=모험단1&season=11')
    await vi.waitFor(() => {
      expect(document.title).toBe('활동 기록 - DFragon 디프래곤')
      expect(container.querySelector('main h1')?.textContent).toBe('모험단1')
      expect(container.querySelector('nav[aria-label="시즌"] [aria-current]')?.textContent).toBe(
        '천해천'
      )
    })
    expect(currentMenu()).toBe('활동 기록')
    expect(container.querySelector('nav[aria-label="시즌"] button:disabled')?.textContent).toBe(
      '마계'
    )
    await clickText('main button[aria-expanded]', '지난 시즌')
    expect(container.querySelector('main [aria-label="시즌 클리어"]')?.textContent).toContain(
      '디레지에 레이드'
    )
    await clickText('nav[aria-label="시즌"] button', '중천')
    await vi.waitFor(() => expect(requestedPaths(activityUrl)).toHaveLength(2))
    expect(container.querySelector('main [aria-label="시즌 합계"]')).toBeNull()
    expect(container.querySelector('main [aria-label="시즌 클리어"]')).toBeNull()
    await act(async () => pending.resolve())
    await vi.waitFor(() => {
      const search = new URLSearchParams(window.location.search)
      expect(search.get('adventureName')).toBe('모험단1')
      expect(search.get('season')).toBe('10')
      expect(container.querySelector('main [aria-label="시즌 합계"]')).not.toBeNull()
      expect(
        container
          .querySelector('main [aria-label="시즌 클리어"] [aria-expanded]')
          ?.getAttribute('aria-expanded')
      ).toBe('false')
    })
    await searchName('모험단1')
    await vi.waitFor(() =>
      expect(requestedPaths(activityUrl).map((url) => url.searchParams.get('season'))).toEqual([
        '11',
        '10',
        '10'
      ])
    )
    expect(container.querySelector('main [aria-label="활동 기록 탭"]')).toBeNull()
    expect(requested.filter(({ pathname }) => pathname.includes('/account/adventures'))).toEqual([])
    expect(requested.filter(({ pathname }) => pathname.includes('/seasons/'))).toEqual([])

    const enchant = siteMenu().querySelector<HTMLAnchorElement>('a[href="/lab/auction-orbs"]')!
    await act(async () => enchant.click())
    await waitForPath('/lab/auction-orbs')
    await vi.waitFor(() => expect(mainSearchBox()?.querySelector('input')?.value).toBe('모험단1'))
  } finally {
    pending.resolve()
  }
})

it('공개 캐릭터가 있어도 활동이 없으면 최신 시즌 합계는 0이고 클리어 목록이 없다', async () => {
  const activity = activityRecordFixture(11)
  const rarity = { legendary: 0, epic: 0, primeval: 0, mythic: 0 }
  server.use(
    http.get(PUBLIC_ACTIVITY_URL, () =>
      HttpResponse.json({
        ...activity,
        days: [],
        summary: {
          raids: [],
          legions: [],
          items: rarity,
          oaths: rarity,
          enhancement: {
            attempts: 0,
            amplify: [],
            reinforce: [],
            amplifyBelow10: 0,
            reinforceBelow12: 0,
            refine: 0
          }
        }
      })
    ),
    ...publicActivityRecordHandlers
  )
  await openAccountPath('/lab/activity?adventureName=모험단1')
  await vi.waitFor(() =>
    expect(container.querySelector('main [aria-label="시즌 합계"]')?.textContent).toBe(
      '레이드0레기온0아이템0강화0'
    )
  )
  expect(container.querySelector('main [aria-label="시즌 클리어"]')).toBeNull()
  expect(requestedPaths('/public/adventures/31/activity').map((url) => url.search)).toEqual([''])
})

it.each([
  ['모험단3', '공개 캐릭터가 없습니다.'],
  ['없는모험단', '존재하지 않는 모험단입니다. 모험단명을 확인해 주세요.']
])('활동 기록 공개 검색에서 %s의 집계 없이 검색 결과를 안내한다', async (name, message) => {
  server.use(...publicActivityRecordHandlers)
  await openAccountPath(`/lab/activity?adventureName=${name}`)
  await vi.waitFor(() => expect(container.querySelector('main')?.textContent).toContain(message))
  expect(requested.filter(({ pathname }) => pathname.endsWith('/activity'))).toEqual([])
})

it('공개 활동 조회 오류를 다시 시도하고 허용되지 않는 시즌에서는 최신 시즌을 연다', async () => {
  server.use(
    http.get(PUBLIC_ACTIVITY_URL, () =>
      HttpResponse.json({ error: { code: 'INVALID_CHARACTER_QUERY' } }, { status: 400 })
    ),
    ...publicActivityRecordHandlers
  )
  await openAccountPath('/lab/activity?adventureName=모험단1&season=9')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
      '검색 조건을 확인해 주세요.'
    )
  )
  await clickText('main button', '다시 시도')
  await vi.waitFor(() => expect(requestedPaths('/public/adventures/31/activity')).toHaveLength(2))
  server.use(http.get(PUBLIC_ACTIVITY_URL, () => HttpResponse.json(activityRecordFixture(11))))
  await clickText('main button', '최신 시즌')
  await vi.waitFor(() =>
    expect(container.querySelector('nav[aria-label="시즌"] [aria-current]')?.textContent).toBe(
      '천해천'
    )
  )
  expect(new URLSearchParams(window.location.search).get('season')).toBeNull()
  expect(new URLSearchParams(window.location.search).get('adventureName')).toBe('모험단1')
})

it('소유자 활동은 같은 모험단의 장비, 타임라인을 열고 필터를 바꿀 때 시즌 상세를 다시 받지 않는다', async () => {
  server.use(...ownedActivityRecordHandlers)
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단2')
  await openAccountPath('/lab/activity?adventureName=다른모험단&season=10')
  await vi.waitFor(() =>
    expect(container.querySelector('nav[aria-label="시즌"] [aria-current]')?.textContent).toBe(
      '중천'
    )
  )
  const seasonDaysPath = '/account/adventures/31/activity/seasons/10/days'
  await vi.waitFor(() => expect(requestedPaths(seasonDaysPath)).toHaveLength(1))
  await clickText('main [aria-label="활동 종류"] [role="tab"]', '레이드')
  await vi.waitFor(() =>
    expect(
      container.querySelector('main [aria-label="활동 종류"] [aria-selected="true"]')?.textContent
    ).toBe('레이드')
  )
  expect(requestedPaths(seasonDaysPath)).toHaveLength(1)
  await clickText('main [aria-label="활동 기록 탭"] [role="tab"]', '장비')
  await vi.waitFor(() => expect(requestedPaths('/account/adventures/31/equipment')).toHaveLength(1))
  await clickText('main [aria-label="활동 기록 탭"] [role="tab"]', '타임라인')
  await vi.waitFor(() => expect(requestedPaths('/account/adventures/31/timeline')).toHaveLength(1))
  await clickText('main [aria-label="활동 기록 탭"] [role="tab"]', '활동')
  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('모험단1'))
  await clickText('main [aria-label="모험단 선택"] [role="tab"]', '모험단2')
  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('모험단2'))

  expect(requestedPaths(seasonDaysPath)).toHaveLength(1)
  expect(window.location.search).toBe('?season=10')
  expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBe('모험단2')
  expect(requestedPaths('/account/adventures/31/weekly')).toEqual([])
  expect(requestedPaths('/account/adventures/32/weekly')).toEqual([])
  expect(requested.filter(({ pathname }) => pathname.includes('/public/adventures'))).toEqual([])
})

it.each([
  ['장비', '서버', '시로코', '/account/adventures/31/equipment', 'server', 'siroco'],
  ['타임라인', '종류', '드랍', '/account/adventures/31/timeline', 'kind', 'acquisition']
])(
  '같은 소유자의 권한을 다시 확인하면 %s 탭과 필터를 유지한다',
  async (tab, group, filter, path, parameter, value) => {
    const pending = Promise.withResolvers<void>()
    const tabs = 'main [aria-label="활동 기록 탭"]'
    const filters = `main [role="group"][aria-label="${group}"]`
    server.use(adventureHandlers.single, ...ownedActivityRecordHandlers)
    await openAccountPath('/lab/activity')
    await vi.waitFor(() =>
      expect(container.querySelector(`${tabs} [aria-selected="true"]`)?.textContent).toBe('활동')
    )
    await clickText(`${tabs} [role="tab"]`, tab)
    await vi.waitFor(() => expect(container.querySelector(`${filters} button`)).not.toBeNull())
    await clickText(`${filters} button`, filter)
    await vi.waitFor(() =>
      expect(requestedPaths(path).map((url) => url.searchParams.get(parameter))).toContain(value)
    )

    server.use(
      http.get(`${SITE_API_URL}/account/adventures`, async () => {
        await pending.promise

        return HttpResponse.json({
          adventures: [
            {
              adventureId: '31',
              adventureName: '모험단1',
              color: 'blue',
              needsVerification: false,
              defaultVisible: true
            }
          ]
        })
      })
    )

    try {
      await returnToTab(true)
      await vi.waitFor(() =>
        expect(container.querySelector('main [role="status"]')?.textContent).toBe('모험단 조회 중')
      )
      expect(container.querySelector(filters)).toBeNull()
      expect(container.querySelector('main table')).toBeNull()

      await act(async () => pending.resolve())
      await vi.waitFor(() => {
        expect(container.querySelector(`${tabs} [aria-selected="true"]`)?.textContent).toBe(tab)
        expect(container.querySelector(`${filters} [aria-pressed="true"]`)?.textContent).toBe(
          filter
        )
      })
    } finally {
      pending.resolve()
    }
  }
)

it('같은 모험단 ID의 소유자가 바뀌거나 로그아웃하면 직전 계정의 활동을 그리지 않는다', async () => {
  const pending = Promise.withResolvers<void>()
  const accounts: Array<string | null> = []
  const activity = activityRecordFixture(11)
  server.use(
    http.get(ADVENTURE_ACTIVITY_URL, async ({ request }) => {
      const accountId = request.headers.get('X-DFragon-Account-Id')
      accounts.push(accountId)
      if (accountId === '2') {
        await pending.promise
      }
      const attempts = accountId === '1' ? 917 : 821

      return HttpResponse.json({
        ...activity,
        days: [],
        summary: { ...activity.summary, enhancement: { ...activity.summary.enhancement, attempts } }
      })
    }),
    ...ownedActivityRecordHandlers
  )
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단1')

  function attempts(): string | null | undefined {
    const summary = container.querySelector('main [aria-label="시즌 합계"]')

    return summary?.textContent.split('강화').at(-1)
  }

  try {
    await openAccountPath('/lab/activity')
    await vi.waitFor(() => expect(attempts()).toBe('917'))
    server.use(
      http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account: SECOND_ACCOUNT }))
    )
    await returnToTab(true)
    await vi.waitFor(() => expect(accounts).toContain('2'))
    expect(attempts()).toBeUndefined()
    await act(async () => pending.resolve())
    await vi.waitFor(() => expect(attempts()).toBe('821'))

    server.use(...publicActivityRecordHandlers)
    await returnToTab(true)
    await vi.waitFor(() => {
      expect(mainSearchBox()?.querySelector('input')?.value).toBe('모험단1')
      expect(attempts()).toBe('1,826')
    })
    expect(container.querySelector('main [aria-label="활동 기록 탭"]')).toBeNull()
    expect(requestedPaths('/public/adventures/31/activity')).toHaveLength(1)
  } finally {
    pending.resolve()
  }
})

it('소유자 활동 탭이 재인증 오류를 받으면 기존 집계와 소유자 탭을 가린다', async () => {
  server.use(adventureHandlers.single, ...ownedActivityRecordHandlers)
  await openAccountPath('/lab/activity')
  await vi.waitFor(() =>
    expect(container.querySelector('main [aria-label="시즌 합계"]')).not.toBeNull()
  )
  server.use(
    http.get(ADVENTURE_ACTIVITY_URL, () =>
      HttpResponse.json({ error: { code: 'ADVENTURE_REVERIFICATION_REQUIRED' } }, { status: 409 })
    )
  )
  await clickText('nav[aria-label="시즌"] button', '중천')
  await waitForDefaultAdventureSearch()
  await clickText(labAdventureTabs, '내 모험단')
  await waitForPath('/account/adventure-verification')
  expect(container.querySelector('main [aria-label="시즌 합계"]')).toBeNull()
  expect(container.querySelector('main [aria-label="활동 기록 탭"]')).toBeNull()
  expect(requestedPaths('/account/adventures/31/activity/seasons/10/days')).toEqual([])
  await vi.waitFor(() =>
    expect(container.querySelector('main form strong')?.textContent).toBe('모험단1')
  )
})

const labAdventures = ['/lab/epic-souls', '/lab/auction-orbs']
const searchableLabAdventures = [...labAdventures, '/lab/activity']
const labAdventureTabs = 'main [aria-label="모험단 선택"] [role="tab"]'

it.each(searchableLabAdventures)(
  '%s는 비로그인 상태에서 빈 모험단 검색창을 본문 중앙보다 위에 둔다',
  async (path) => {
    await openAccountPath(path)
    await vi.waitFor(() => expect(mainSearchBox()).not.toBeNull())
    expect(mainSearchBox().closest('main > .site-panel-fill.site-empty-search')).not.toBeNull()
  }
)

function labAdventureTabLabels(): (string | null)[] {
  return [...container.querySelectorAll(labAdventureTabs)].map((tab) => tab.textContent)
}

async function waitForDefaultAdventureSearch(): Promise<void> {
  await vi.waitFor(() => {
    expect(labAdventureTabLabels()).toEqual(['내 모험단', '검색'])
    expect(container.querySelector(`${labAdventureTabs}[aria-selected="true"]`)?.textContent).toBe(
      '검색'
    )
    expect(mainSearchBox()?.querySelector('input')?.value).toBe('')
  })
}

it.each(searchableLabAdventures)(
  '%s에서 로그인한 채 공개 검색과 내 모험단을 오가면 검색 이름과 활동 시즌을 유지한다',
  async (path) => {
    const activity = path === '/lab/activity'
    const auction = path === '/lab/auction-orbs'
    const ownedPath = activity
      ? '/account/adventures/31/activity'
      : '/account/adventures/31/characters'
    const publicPath = activity
      ? '/public/adventures/32/activity'
      : '/public/adventures/32/characters'
    const season = activity ? '10' : null
    server.use(
      adventureHandlers.member,
      adventureHandlers.single,
      ...publicActivityRecordHandlers,
      ...auctionHandlers,
      ...ownedActivityRecordHandlers,
      epicSoulsHandlers.recoveries
    )

    await openAccountPath(activity ? path + '?season=10' : path)
    await vi.waitFor(() => {
      expect(labAdventureTabLabels()).toEqual(['모험단1', '검색'])
      expect(
        container.querySelector(`${labAdventureTabs}[aria-selected="true"]`)?.textContent
      ).toBe('모험단1')
      expect(requestedPaths(ownedPath)).not.toHaveLength(0)
      if (activity) {
        expect(container.querySelector('main h1')?.textContent).toBe('모험단1')
        expect(container.querySelector('main [aria-label="시즌 합계"]')).not.toBeNull()
      }
    })
    expect(mainSearchBox()).toBeNull()

    const requestCountBeforeSearch = requested.length
    await clickText(labAdventureTabs, '검색')
    await vi.waitFor(() => expect(mainSearchBox()).not.toBeNull())
    await searchName(' 모험단2 ')

    if (auction) {
      await waitForAuctionPreview()
      await selectAuctionOrb('diregie', '제6사도 디레지에 보주')
    }

    await vi.waitFor(() => {
      expect(requestedPaths(publicPath)).not.toHaveLength(0)
      if (activity) {
        expect(container.querySelector('main h1')?.textContent).toBe('모험단2')
        expect(container.querySelector('main [aria-label="시즌 합계"]')).not.toBeNull()
        expect(container.querySelector('main [aria-label="활동 기록 탭"]')).toBeNull()
      } else {
        expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
        expect(container.querySelector('main tbody')?.textContent).not.toContain('캐릭터1')
      }
    })
    const publicSearch = new URLSearchParams(window.location.search)
    expect(publicSearch.get('view')).toBe('search')
    expect(publicSearch.get('adventureName')).toBe('모험단2')
    expect(publicSearch.get('season')).toBe(season)
    expect(
      requested
        .slice(requestCountBeforeSearch)
        .filter(({ pathname }) => pathname.includes('/account/adventures/'))
    ).toEqual([])
    expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단2'])
    await act(async () =>
      mainSearchBox()
        .querySelector<HTMLButtonElement>('button[aria-label="검색어 지우기"]')!
        .click()
    )
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('button[aria-label="모험단2 최근 목록에서 지우기"]')!
        .click()
    )
    expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])

    await clickText(labAdventureTabs, '모험단1')
    await vi.waitFor(() => {
      const ownedSearch = new URLSearchParams(window.location.search)
      expect(ownedSearch.has('view')).toBe(false)
      expect(ownedSearch.has('adventureName')).toBe(false)
      expect(ownedSearch.get('season')).toBe(season)
      expect(mainSearchBox()).toBeNull()
      expect(
        container.querySelector(`${labAdventureTabs}[aria-selected="true"]`)?.textContent
      ).toBe('모험단1')
    })
    await clickText(labAdventureTabs, '검색')
    await vi.waitFor(() => {
      const reopened = new URLSearchParams(window.location.search)
      expect(reopened.get('view')).toBe('search')
      expect(reopened.get('season')).toBe(season)
      expect(mainSearchBox()?.querySelector('input')?.value).toBe('모험단2')
      if (activity) {
        expect(container.querySelector('main h1')?.textContent).toBe('모험단2')
      } else {
        expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
      }
    })
    expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])

    await searchName('모험단2')
    await vi.waitFor(() =>
      expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단2'])
    )
  }
)

it('마부 현황에서 같은 모험단을 공개 검색하면 소유자의 새로고침 실패 수를 표시하지 않는다', async () => {
  server.use(
    adventureHandlers.member,
    adventureHandlers.single,
    ...auctionHandlers,
    ...publicAdventureHandlers
  )
  await openAccountPath('/lab/auction-orbs')
  await waitForAuctionPreview()
  await selectAuctionOrb('diregie', '제6사도 디레지에 보주')
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  server.use(http.post(compareUrl, failure))
  await clickText('main button', '새로고침')
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('새로고침 실패')
  )
  await clickText(labAdventureTabs, '검색')
  await vi.waitFor(() => expect(mainSearchBox()).not.toBeNull())
  await searchName('모험단1')
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  expect(container.querySelector('main')?.textContent).not.toContain('새로고침 실패')
})

it('미연동 계정은 인증 화면에서 뒤로 가면 검색 이름과 시즌을 복원한다', async () => {
  server.use(adventureHandlers.member, adventureHandlers.unlinked, ...publicActivityRecordHandlers)
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단1')
  await openAccountPath('/lab/activity?season=10')
  await waitForDefaultAdventureSearch()
  await searchName('모험단2')
  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('모험단2'))
  const search = new URLSearchParams(window.location.search)
  expect(search.get('view')).toBe('search')
  expect(search.get('adventureName')).toBe('모험단2')
  expect(search.get('season')).toBe('10')

  await act(async () => window.history.back())
  await waitForDefaultAdventureSearch()
  await act(async () => window.history.forward())
  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('모험단2'))

  await clickText(labAdventureTabs, '내 모험단')
  await waitForPath('/account/adventure-verification')

  await act(async () => window.history.back())
  await waitForPath('/lab/activity')
  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('모험단2'))
  expect(new URLSearchParams(window.location.search).toString()).toBe(search.toString())
  await act(async () => window.history.forward())
  await waitForPath('/account/adventure-verification')
})

it('로그인한 검색 탭에서 첫 결과를 보고 뒤로 가면 검색 전의 빈 입력창으로 돌아간다', async () => {
  server.use(adventureHandlers.member, adventureHandlers.single, ...publicActivityRecordHandlers)
  const savedName = 'dfragon:lab:public-adventure-name'
  localStorage.setItem(savedName, '모험단1')
  await openAccountPath('/lab/activity?view=search')
  await vi.waitFor(() => expect(mainSearchBox()?.querySelector('input')?.value).toBe(''))
  await searchName('모험단2')
  await vi.waitFor(() => expect(container.querySelector('main h1')?.textContent).toBe('모험단2'))

  expect(localStorage.getItem(savedName)).toBe('모험단1')
  await act(async () => window.history.back())
  await vi.waitFor(() => {
    expect(window.location.search).toBe('?view=search')
    expect(mainSearchBox().querySelector('input')?.value).toBe('')
    expect(container.querySelector('main h1')).toBeNull()
  })
})

it('활동 기록 공개 검색 주소를 로그인 상태로 열고 계정을 바꿔도 소유자 데이터를 조회하지 않는다', async () => {
  server.use(adventureHandlers.member, adventureHandlers.single, ...publicActivityRecordHandlers)
  await openAccountPath('/lab/activity?view=search&adventureName=모험단1&season=10')
  await vi.waitFor(() => {
    expect(labAdventureTabLabels()).toEqual(['모험단1', '검색'])
    expect(container.querySelector(`${labAdventureTabs}[aria-selected="true"]`)?.textContent).toBe(
      '검색'
    )
    expect(container.querySelector('main [aria-label="시즌 합계"]')).not.toBeNull()
  })

  expect(container.querySelector('.site-mobile-header')!.textContent).not.toContain('활동 기록')

  server.use(
    http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account: SECOND_ACCOUNT })),
    adventureHandlers.secondOnly
  )
  await returnToTab(true)
  await vi.waitFor(() => {
    expect(labAdventureTabLabels()).toEqual(['모험단2', '검색'])
    expect(container.querySelector('main h1')?.textContent).toBe('모험단1')
    expect(container.querySelector('main [aria-label="시즌 합계"]')).not.toBeNull()
  })
  expect(mainSearchBox().querySelector('input')?.value).toBe('모험단1')
  expect(container.querySelector('main [aria-label="활동 기록 탭"]')).toBeNull()
  expect(
    requestedPaths('/public/adventures/31/activity').map((url) => url.searchParams.get('season'))
  ).toContain('10')
  expect(requested.filter(({ pathname }) => pathname.includes('/account/adventures/'))).toEqual([])
})

it.each([
  ['/lab/epic-souls', '/lab/auction-orbs'],
  ['/lab/auction-orbs', '/lab/epic-souls']
])('%s에서 비로그인으로 검색한 모험단을 %s에서도 바로 조회한다', async (from, to) => {
  server.use(...publicAdventureHandlers, epicSoulsHandlers.recoveries, ...auctionHandlers)
  await openAccountPath(from)
  await vi.waitFor(() => expect(mainSearchBox()).not.toBeNull())
  expect(mainSearchBox().closest('main > .site-panel-fill.site-empty-search')).not.toBeNull()
  expect(container.querySelector('main h1')).toBeNull()
  await searchName(' 모험단1 ')
  if (from === '/lab/auction-orbs') {
    await waitForAuctionPreview()
  } else {
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    )
  }
  expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBe('모험단1')
  const link = siteMenu().querySelector<HTMLAnchorElement>(`a[href="${to}"]`)!
  await act(async () => link.click())
  await waitForPath(to)
  await vi.waitFor(() => expect(requestedPaths('/public/adventures/31/characters')).toHaveLength(2))
  if (to === '/lab/auction-orbs') {
    await waitForAuctionPreview()
  } else {
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    )
  }
  expect(requestedPaths('/characters/auction-orbs')).toEqual([])
  expect(window.location.search).toBe('')
  expect(mainSearchBox().querySelector('input')?.value).toBe('모험단1')
  expect(container.querySelector('main .site-panel-fill')).toBeNull()
})

it('주소에 숫자로만 된 모험단 이름이 있으면 문자열로 검색하고 저장한다', async () => {
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단1')
  server.use(
    http.get(`${SITE_API_URL}/public/adventures/by-name/123`, () =>
      HttpResponse.json({ adventureId: '31', adventureName: '123', hasVisibleCharacters: true })
    ),
    http.get(`${SITE_API_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '123',
        characters: storyRankedCharacters(1)
      })
    ),
    epicSoulsHandlers.recoveries
  )
  await openAccountPath('/lab/epic-souls?adventureName=123')
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  expect(mainSearchBox().querySelector('input')?.value).toBe('123')
  expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBe('123')
})

it.each(['adventureName=모험단2&adventureName=모험단3', 'adventureName={}', 'adventureName=%20'])(
  '잘못된 모험단 검색 주소 %s에서는 저장된 이름을 지우거나 조회하지 않는다',
  async (query) => {
    localStorage.setItem('dfragon:lab:public-adventure-name', '모험단1')
    await openAccountPath(`/lab/auction-orbs?${query}`)
    await vi.waitFor(() => expect(mainSearchBox()?.querySelector('input')?.value).toBe(''))
    expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBe('모험단1')
    expect(requested.some((url) => url.pathname.includes('/public/adventures/'))).toBe(false)
  }
)

it('주소의 모험단 이름이 비어 있으면 이전 검색을 지우고 검색창만 표시한다', async () => {
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단1')
  await openAccountPath('/lab/epic-souls?adventureName=')
  await vi.waitFor(() => expect(mainSearchBox()?.querySelector('input')?.value).toBe(''))
  expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBeNull()
  expect(container.querySelector('main .site-panel-fill')).not.toBeNull()
  expect(requested.some((url) => url.pathname.includes('/public/adventures/'))).toBe(false)
})

it('브라우저가 저장소 접근을 막아도 비로그인으로 검색할 수 있다', async () => {
  server.use(...publicAdventureHandlers, epicSoulsHandlers.recoveries)
  function denied(): never {
    throw new DOMException('저장소 접근 차단', 'SecurityError')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied)
  await openAccountPath('/lab/epic-souls')
  await vi.waitFor(() => expect(mainSearchBox()?.querySelector('input')?.value).toBe(''))
  await searchName('모험단1')
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  expect(new URLSearchParams(window.location.search).get('adventureName')).toBe('모험단1')
})

it.each(labAdventures)(
  '%s에서 비로그인 검색과 재검색, 뒤로 가기는 공개 목록만 사용한다',
  async (path) => {
    server.use(...publicAdventureHandlers, epicSoulsHandlers.recoveries, ...auctionHandlers)
    await openAccountPath(path + '?adventureId=92')
    await vi.waitFor(() => expect(mainSearchBox()).not.toBeNull())
    expect(mainSearchBox().querySelector('[aria-label="검색 대상"]')).toBeNull()
    expect(container.querySelector('main table')).toBeNull()
    expect(requestedPaths('/public/adventures/92/characters')).toEqual([])

    await searchName(' 모험단1 ')
    if (path === '/lab/auction-orbs') {
      await waitForAuctionPreview()
      expect(requestedPaths('/characters/auction-orbs')).toEqual([])
      await selectAuctionOrb('diregie', '제6사도 디레지에 보주')
    }
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    )
    expect(new URLSearchParams(window.location.search).get('adventureName')).toBe('모험단1')
    expect(window.location.pathname).toBe(path)
    expect(requestedPaths('/public/adventures/31/characters')).toHaveLength(1)

    await searchName('모험단2')
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
    )
    expect(container.querySelector('main tbody')?.textContent).not.toContain('캐릭터1')
    expect(requestedPaths('/public/adventures/32/characters')).toHaveLength(1)
    await act(async () => window.history.back())
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    )
    expect(mainSearchBox().querySelector('input')?.value).toBe('모험단1')
    expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBe('모험단1')
    expect(requested.some((url) => url.pathname.includes('/account/adventures'))).toBe(false)
    expect(adventureRequests()).toEqual([])
  }
)

it.each(['재검색', '브라우저 탭 복귀'])(
  '마부 현황에서 %s 후 공개 목록을 다시 받아도 던전과 보주 선택, 새로고침 실패 안내를 유지한다',
  async (action) => {
    server.use(...publicAdventureHandlers, ...auctionHandlers)
    await openAccountPath('/lab/auction-orbs?adventureName=모험단1')
    await waitForAuctionPreview()
    await clickText('main button', '아포칼립스')
    await selectAuctionOrb('antienbi', '신실한 소코르스 보주')
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터4')
    )

    const refresh = Promise.withResolvers<void>()
    const roster = Promise.withResolvers<void>()
    server.use(
      http.post(compareUrl, async () => {
        await refresh.promise

        return failure()
      }),
      http.get(`${SITE_API_URL}/public/adventures/31/characters`, async () => {
        await roster.promise

        return HttpResponse.json({
          adventureId: '31',
          adventureName: '모험단1',
          characters: storyRankedCharacters(4).slice(3)
        })
      })
    )

    try {
      await clickText('main button', '새로고침')
      await vi.waitFor(() =>
        expect(container.querySelector('main')?.textContent).toContain('새로고침 중')
      )
      if (action === '재검색') {
        await searchName('모험단1')
      } else {
        await returnToTab(true)
      }
      await vi.waitFor(() => {
        expect(requestedPaths('/public/adventures/31/characters')).toHaveLength(2)
        expect(container.querySelector('main tbody')).toBeNull()
      })
      await act(async () => refresh.resolve())
      await act(async () => roster.resolve())
      await vi.waitFor(() => {
        expect(
          container.querySelector('main [data-dungeon="antienbi"] button[aria-pressed="true"]')
            ?.textContent
        ).toContain('신실한 소코르스 보주')
        expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터4')
        expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
          '1명 새로고침 실패'
        )
      })
    } finally {
      refresh.resolve()
      roster.resolve()
    }
  }
)

it('비로그인 검색은 없는 모험단, 공개 캐릭터 없음, 통신 실패를 구분하고 같은 이름을 다시 검색한다', async () => {
  server.use(...publicAdventureHandlers, epicSoulsHandlers.recoveries)
  await openAccountPath('/lab/epic-souls?adventureName=없는모험단')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toContain(
      '존재하지 않는 모험단입니다.'
    )
  )
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])
  expect(container.querySelector('main .site-panel-fill')).toBeNull()
  await searchName('모험단3')
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('공개 캐릭터가 없습니다.')
  )
  expect(requestedPaths('/public/adventures/33/characters')).toEqual([])

  server.use(
    http.get(`${SITE_API_URL}/public/adventures/31/characters`, () => HttpResponse.error(), {
      once: true
    })
  )
  await searchName('모험단1')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toContain(
      '검색 서버에 연결하지 못했습니다.'
    )
  )
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단3'])
  await searchName('모험단1')
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단1', '모험단3'])
})

it('최근 목록에서 지운 모험단은 탭으로 돌아와 자동 조회해도 다시 저장하지 않는다', async () => {
  server.use(...publicAdventureHandlers, epicSoulsHandlers.recoveries)
  await openAccountPath('/lab/epic-souls?adventureName=모험단1')
  await vi.waitFor(() =>
    expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단1'])
  )
  const box = mainSearchBox()
  await act(async () =>
    box.querySelector<HTMLButtonElement>('button[aria-label="검색어 지우기"]')!.click()
  )
  const remove = document.querySelector<HTMLButtonElement>(
    'button[aria-label="모험단1 최근 목록에서 지우기"]'
  )!
  await act(async () => remove.click())
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])

  await returnToTab(true)
  await vi.waitFor(() => expect(requestedPaths('/public/adventures/31/characters')).toHaveLength(2))
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])
})

it.each(labAdventures)(
  '%s에서 로그인하면 인증 모험단을 표시하고 로그아웃하면 비로그인 검색을 복원한다',
  async (path) => {
    server.use(
      ...publicAdventureHandlers,
      epicSoulsHandlers.recoveries,
      epicSoulsHandlers.characters,
      ...auctionHandlers
    )
    await openAccountPath(path + '?adventureName=모험단2')
    if (path === '/lab/auction-orbs') {
      await waitForAuctionPreview()
      await selectAuctionOrb('diregie', '제6사도 디레지에 보주')
    }
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
    )

    server.use(adventureHandlers.member, adventureHandlers.single)
    await returnToTab()
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    )
    expect(mainSearchBox()).toBeNull()
    expect(window.location.search).toBe('')
    expect(requestedPaths('/account/adventures/31/characters')).toHaveLength(1)

    server.use(adventureHandlers.guest)
    await returnToTab()
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
    )
    expect(mainSearchBox().querySelector('input')?.value).toBe('모험단2')
  }
)

it.each(searchableLabAdventures)(
  '%s는 미연동 계정에서 내 모험단을 선택하면 바로 인증 화면을 연다',
  async (path) => {
    server.use(adventureHandlers.member, adventureHandlers.unlinked)
    window.history.replaceState(null, '', path)
    await act(async () => root.render(<WebApp host={host} />))
    await waitForDefaultAdventureSearch()
    await clickText(labAdventureTabs, '내 모험단')

    await waitForPath('/account/adventure-verification')
    await vi.waitFor(() =>
      expect(container.querySelector('main h1')?.textContent).toBe('모험단 연동')
    )
    expect(window.location.search).toBe('')
    expect(requestedPaths('/lab/auction-orbs')).toEqual([])
    expect(adventureRequests()).toEqual([])
  }
)

it.each(searchableLabAdventures)(
  '%s는 재인증 대상만 있을 때 내 모험단을 선택하면 바로 재인증 화면을 연다',
  async (path) => {
    const characters = vi.fn(failure)
    server.use(
      adventureHandlers.member,
      adventureHandlers.reverify,
      http.get(ownedCharactersUrl, characters)
    )
    window.history.replaceState(null, '', path)
    await act(async () => root.render(<WebApp host={host} />))
    await waitForDefaultAdventureSearch()
    await clickText(labAdventureTabs, '내 모험단')

    await waitForPath('/account/adventure-verification')
    expect(characters).not.toHaveBeenCalled()
    expect(requestedPaths('/lab/auction-orbs')).toEqual([])
    await vi.waitFor(() =>
      expect(container.querySelector('main form strong')?.textContent).toBe('모험단3')
    )
  }
)

it('숨은 에소찾기는 세션 확인에 실패하면 다시 시도하기 전까지 연동 목록을 요청하지 않는다', async () => {
  const pending = Promise.withResolvers<void>()
  server.use(
    http.get(`${SITE_API_URL}/auth/session`, async () => {
      await pending.promise

      return failure()
    })
  )
  window.history.replaceState(null, '', '/lab/epic-souls')
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="status"]')?.textContent).toBe('로그인 확인 중')
  )
  await act(async () => pending.resolve())
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
      '로그인 상태를 확인하지 못했습니다.'
    )
  )
  expect(requestedPaths('/account/adventures')).toEqual([])

  server.use(adventureHandlers.member, adventureHandlers.unlinked)
  const retry = container.querySelector<HTMLButtonElement>('main button')!
  expect(retry.textContent).toBe('다시 시도')
  await act(async () => retry.click())
  await waitForDefaultAdventureSearch()
})

it('마부 현황은 URL과 이전에 저장한 이름을 무시하고 소유권을 잃은 모험단의 비교를 요청하지 않는다', async () => {
  const reads: string[] = []
  server.use(
    adventureHandlers.member,
    adventureHandlers.single,
    http.get(ownedCharactersUrl, ({ params, request }) => {
      reads.push(`${request.headers.get('X-DFragon-Account-Id')}/${params.adventureId}`)

      return HttpResponse.json({ error: { code: 'OWNED_ADVENTURE_NOT_FOUND' } }, { status: 404 })
    })
  )
  localStorage.setItem(
    'dfragon:my-adventure',
    JSON.stringify({ state: { adventureName: '모험단2' }, version: 0 })
  )
  window.history.replaceState(null, '', '/lab/auction-orbs?adventureId=92&adventureName=모험단2')
  await act(async () => root.render(<WebApp host={host} />))

  await waitForDefaultAdventureSearch()
  expect(reads).toEqual(['1/31'])
  expect(adventureRequests()).toEqual([])
  expect(requestedPaths('/lab/auction-orbs')).toEqual([])
  expect(requestedPaths('/characters/auction-orbs')).toEqual([])
})

it.each(
  labAdventures.flatMap((path) => [
    { path, guest: true, action: '로그인' },
    { path, guest: false, action: '계정 전환' }
  ])
)(
  '$path 화면에서 $action 후 이전 새로고침이 끝나기 전에 새 계정으로 새로고침할 수 있다',
  async ({ path, guest }) => {
    const epic = path === '/lab/epic-souls'
    const refreshUrl = epic ? EPIC_SOUL_RECOVERY_URL : compareUrl
    const handlers = epic
      ? [epicSoulsHandlers.characters, epicSoulsHandlers.recoveries]
      : auctionHandlers
    const initial = guest
      ? [adventureHandlers.guest, ...publicAdventureHandlers]
      : [adventureHandlers.member, adventureHandlers.single]
    server.use(...initial, ...handlers)

    function refreshButton() {
      return [...container.querySelectorAll<HTMLButtonElement>('main button')].find(
        (button) => button.textContent === '새로고침'
      )
    }

    await openAccountPath(guest ? path + '?adventureName=모험단1' : path)
    if (!epic) {
      await waitForAuctionPreview()
      await selectAuctionOrb('diregie', '제6사도 디레지에 보주')
    }
    await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    const pending = Promise.withResolvers<void>()
    const previous = vi.fn(async () => {
      await pending.promise

      return failure()
    })
    server.use(http.post(refreshUrl, previous))

    try {
      await clickText('main button', '새로고침')
      await vi.waitFor(() => expect(previous).toHaveBeenCalled())
      server.use(
        http.get(`${SITE_API_URL}/auth/session`, () =>
          HttpResponse.json({ account: SECOND_ACCOUNT })
        ),
        adventureHandlers.secondOnly,
        ...handlers
      )
      await returnToTab()
      await vi.waitFor(() => {
        expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
        expect(refreshButton()?.disabled).toBe(false)
      })
      const next = vi.fn(failure)
      server.use(http.post(refreshUrl, next))
      await clickText('main button', '새로고침')
      await vi.waitFor(() => expect(next).toHaveBeenCalled())
    } finally {
      await act(async () => pending.resolve())
    }
  }
)

it.each([
  [404, 'OWNED_ADVENTURE_NOT_FOUND'],
  [409, 'ADVENTURE_REVERIFICATION_REQUIRED']
] as const)(
  '모험단 조회가 %s이면 권한을 잃은 탭을 빼고 남은 모험단으로 전환한다',
  async (status, code) => {
    server.use(
      adventureHandlers.member,
      adventureHandlers.multiple,
      http.get(`${SITE_API_URL}/account/adventures/32/characters`, () =>
        HttpResponse.json({ error: { code } }, { status })
      ),
      epicSoulsHandlers.characters,
      epicSoulsHandlers.recoveries
    )
    await openAccountPath('/lab/epic-souls')
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    )
    await clickText('main [role="tab"]', '모험단2')
    await vi.waitFor(() => {
      expect(labAdventureTabLabels()).toEqual(['모험단1', '검색'])
      expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
    })
    expect(requestedPaths('/account/adventures/32/characters')).toHaveLength(1)
  }
)

it('마부 현황은 탭에 돌아오면 바뀐 연동 목록을 재확인하고 해제된 모험단을 표시하지 않는다', async () => {
  server.use(adventureHandlers.member, adventureHandlers.multiple, ...auctionHandlers)
  await openAccountPath('/lab/auction-orbs')
  await waitForAuctionPreview()
  await selectAuctionOrb('diregie', '제6사도 디레지에 보주')
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터1')
  )
  server.use(adventureHandlers.secondOnly)
  await returnToTab(true)
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain('캐릭터8')
  )
  expect(requestedPaths('/account/adventures/31/characters')).toHaveLength(1)
  expect(labAdventureTabLabels()).toEqual(['모험단2', '검색'])
  expect(
    [...container.querySelectorAll('main tbody a')].map((link) => link.textContent)
  ).not.toContain('캐릭터1')

  server.use(adventureHandlers.unlinked)
  await returnToTab(true)
  await waitForDefaultAdventureSearch()
  expect(requestedPaths('/account/adventures/32/characters')).toHaveLength(1)
  expect(container.querySelector('main table')).toBeNull()
})

it('옛 멀티서치 주소는 기록을 늘리지 않고 실험실 멀티서치 주소로 바꾼다', async () => {
  window.history.replaceState(null, '', '/multisearch')
  const historyLength = window.history.length
  await act(async () => root.render(<WebApp host={host} />))

  await waitForPath('/lab/multisearch')
  expect(window.history.length).toBe(historyLength)
  expect(document.title).toBe('멀티서치 - DFragon 디프래곤')
  await vi.waitFor(() =>
    expect(container.querySelector('section[aria-label="멀티서치 시작"]')).not.toBeNull()
  )
  await act(async () => pasteImage())
  await vi.waitFor(() => expect(seats()).toHaveLength(4))
})

it('옛 검색 주소는 기록을 늘리지 않고 검색 조건을 그대로 둔 /find 주소로 바꾼다', async () => {
  server.use(
    http.get(`${SITE_API_URL}/stats/sets`, failure),
    http.get(`${SITE_API_URL}/stats/items`, failure)
  )
  const [job] = RANKING_JOBS
  window.history.replaceState(null, '', `/rankings?jobId=${job!.jobId}&fameFrom=136000`)
  const historyLength = window.history.length
  await act(async () => root.render(<WebApp host={host} />))

  await waitForPath('/find')
  await vi.waitFor(() => expect(document.title).toBe('조건 검색 - DFragon 디프래곤'))
  expect(window.history.length).toBe(historyLength)
  expect(new URLSearchParams(window.location.search).get('jobId')).toBe(job!.jobId)
  expect(new URLSearchParams(window.location.search).get('fameFrom')).toBe('136000')
})

it('길드 주소를 열면 길드를 받은 뒤 제목이 길드 이름으로 바뀐다', async () => {
  server.use(
    http.get(`${SITE_API_URL}/guilds/guild-1`, () =>
      HttpResponse.json({ guildId: 'guild-1', guildName: '길드1', memberCount: 0, members: [] })
    )
  )
  window.history.replaceState(null, '', '/guilds/guild-1')
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(document.title).toBe('길드1 길드 - DFragon 디프래곤'))
  expect(requested.filter((url) => url.pathname.includes('/guilds/'))).toHaveLength(1)
})

function serveAdventure(): void {
  server.use(
    http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account: FIRST_ACCOUNT })),
    http.get(`${SITE_API_URL}/account/adventures`, () =>
      HttpResponse.json({
        adventures: [
          {
            adventureId: '31',
            adventureName: '합성 모험단',
            color: 'blue',
            needsVerification: false,
            defaultVisible: true,
            defaultWeekly: true
          }
        ]
      })
    ),
    http.get(`${SITE_API_URL}/account/adventures/31/weekly`, () =>
      HttpResponse.json({ adventureName: '합성 모험단', clearNames: [], characters: [] })
    ),
    http.get(`${SITE_API_URL}/account/adventures/31/refresh`, () =>
      HttpResponse.json({ pending: false })
    ),
    http.post(`${SITE_API_URL}/account/adventures/31/refresh`, () =>
      HttpResponse.json({ accepted: true })
    ),
    http.get(`${SITE_API_URL}/account/adventures/31/activity`, failure)
  )
}

function adventureRequests(): string[] {
  return requested
    .map(String)
    .filter((url) => url.startsWith(`${SITE_API_URL}/adventures/`))
    .toSorted()
}

async function expectAdventureLogin(returnTo: string): Promise<void> {
  await waitForPath('/adventures')
  await vi.waitFor(() =>
    expect(container.querySelector('main h1')?.textContent).toBe('로그인이 필요합니다.')
  )
  const login = container.querySelector<HTMLAnchorElement>(
    'main a[href^="/api/auth/discord/start"]'
  )!
  expect(login.textContent).toBe('Discord로 로그인')
  expect(new URL(login.href).searchParams.get('returnTo')).toBe(returnTo)
  expect(currentMenu()).toBe('내 모험단')
}

function expectNoAdventureRequests(): void {
  expect(adventureRequests()).toEqual([])
  expect(
    requested.filter((url) => url.href.startsWith(`${SITE_API_URL}/account/adventures`))
  ).toEqual([])
}

it.each(['', '/equipment', '/timeline'])(
  '예전 모험단 이름 주소 %s는 비공개 API를 조회하지 않고 로그인을 안내한다',
  async (tab) => {
    const old = encodeURIComponent('동네커피')
    await openAccountPath(`/adventures/${old}${tab}`)

    await expectAdventureLogin('/adventures?adventureId=all')
    expectNoAdventureRequests()
  }
)

it('모험단 주소는 브라우저에 저장한 이름을 조회하지 않고 로그인 복귀 주소를 유지한다', async () => {
  localStorage.setItem(
    'dfragon:my-adventure',
    JSON.stringify({ state: { adventureName: '합성 모험단' }, version: 0 })
  )
  const href = '/adventures?season=10#sample'
  await openAccountPath(href)

  await expectAdventureLogin(href)
  const login = container.querySelector<HTMLAnchorElement>(
    'header.site-account-bar a[href^="/api/auth/discord/start"]'
  )!
  expect(new URL(login.href).searchParams.get('returnTo')).toBe(href)
  expectNoAdventureRequests()
})

const FIRST_PROFILE = { username: 'profile1', displayName: '프로필1', avatarUrl: null }
const FIRST_ACCOUNT = { id: '1', ...FIRST_PROFILE }
const SECOND_ACCOUNT = { id: '2', username: 'profile2', displayName: '프로필2', avatarUrl: null }

async function openAccountPath(path: string): Promise<void> {
  window.history.replaceState(null, '', path)
  await act(async () => root.render(<WebApp host={host} />))
}

async function typeAccountInput(placeholder: string, value: string): Promise<void> {
  const input = container.querySelector<HTMLInputElement>(
    `main input[placeholder="${placeholder}"]`
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function returnToTab(bubbles = false): Promise<void> {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles })))
}

it.each([
  [
    '가입하기',
    '/auth/consent',
    { signupId: 'signup-1', termsAccepted: true, privacyAcknowledged: true }
  ],
  ['취소', '/auth/consent/cancel', { signupId: 'signup-1' }]
] as const)(
  '가입 동의 화면에서 %s를 누르면 선택을 저장하고 원래 경로와 검색, 앵커로 돌아간다',
  async (label, endpoint, body) => {
    const requests: unknown[] = []
    const returnTo = '/terms?from=discord#top'
    server.use(
      http.get(`${SITE_API_URL}/auth/consent`, () =>
        HttpResponse.json({
          signupId: 'signup-1',
          profile: FIRST_PROFILE,
          returnTo
        })
      ),
      http.post(`${SITE_API_URL}${endpoint}`, async ({ request }) => {
        requests.push(await request.json())

        return HttpResponse.json({ returnTo })
      })
    )

    await openAccountPath('/account/consent')
    await vi.waitFor(() =>
      expect(container.querySelector('main')?.textContent).toContain('프로필1')
    )
    expect(container.querySelector('main [data-clarity-mask="true"].truncate')?.textContent).toBe(
      FIRST_PROFILE.displayName
    )
    const submit = container.querySelector<HTMLButtonElement>('main button[type="submit"]')!
    expect(submit.disabled).toBe(true)
    expect(
      container.querySelector('main a[aria-label="이용약관 보기"]')?.getAttribute('href')
    ).toBe('/terms')
    expect(
      container.querySelector('main a[aria-label="개인정보처리방침 보기"]')?.getAttribute('href')
    ).toBe('/privacy')
    if (label === '가입하기') {
      await act(async () => container.querySelector<HTMLElement>('main [role="checkbox"]')!.click())
      expect(submit.disabled).toBe(false)
    }

    await clickText('main button', label)
    await waitForPath('/terms')
    expect(window.location.search).toBe('?from=discord')
    expect(window.location.hash).toBe('#top')
    expect(requests).toEqual([body])
  }
)

it('탭에 돌아왔을 때 가입 대기 프로필이 바뀌면 약관 체크를 지우고, 대기가 만료되면 폼을 버린다', async () => {
  let valid = true
  let signupId = 'signup-1'
  let profile = FIRST_PROFILE
  server.use(
    http.get(`${SITE_API_URL}/auth/consent`, () =>
      valid
        ? HttpResponse.json({ signupId, profile, returnTo: '/adventures' })
        : HttpResponse.json(
            {
              error: {
                code: 'INVALID_SIGNUP_CONSENT',
                message: '가입 동의 절차를 다시 시작해 주세요.'
              }
            },
            { status: 400 }
          )
    )
  )

  await openAccountPath('/account/consent')
  await vi.waitFor(() => expect(container.querySelector('main')?.textContent).toContain('프로필1'))
  await act(async () => container.querySelector<HTMLElement>('main [role="checkbox"]')!.click())
  expect(container.querySelector<HTMLButtonElement>('main button[type="submit"]')?.disabled).toBe(
    false
  )

  signupId = 'signup-2'
  profile = SECOND_ACCOUNT
  await returnToTab()
  await vi.waitFor(() => expect(container.querySelector('main')?.textContent).toContain('프로필2'))
  expect(container.querySelector('main')?.textContent).not.toContain('프로필1')
  expect(container.querySelector<HTMLButtonElement>('main button[type="submit"]')?.disabled).toBe(
    true
  )

  valid = false
  await returnToTab()
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
      '가입 동의 절차를 다시 시작해 주세요.'
    )
  )
  expect(container.querySelector('main form')).toBeNull()
  expect(container.querySelector('main')?.textContent).not.toContain('프로필2')
})

const CHALLENGE_ID = '6c0910e9-37c8-4399-b5a3-35bb0a6223e7'

function verificationChallenge() {
  return {
    id: CHALLENGE_ID,
    serverId: 'cain',
    characterId: 'story-character-1',
    characterName: '캐릭터1',
    jobName: '眞 웨펀마스터',
    fame: 136_647,
    slotId: 'WAIST',
    itemId: '20c367fa5eaccbaa7b9fe372d4b94170',
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
    remainingAttempts: 10,
    nextAttemptAt: null
  }
}

it('미연동 계정은 즉시 인증으로 이동하고 이름별 발급 제한을 적용하며 캐릭터명 입력 없이 장비 해제를 확인한다', async ({
  onTestFinished
}) => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  const issuedNames: unknown[] = []
  const confirmations: unknown[] = []
  const challenge = verificationChallenge()
  server.use(
    http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account: FIRST_ACCOUNT })),
    http.get(`${SITE_API_URL}/account/adventures`, ({ request }) => {
      expect(request.headers.get('X-DFragon-Account-Id')).toBe('1')

      return HttpResponse.json({ adventures: [] })
    }),
    http.post(`${SITE_API_URL}/account/adventure-verifications`, async ({ request }) => {
      const input = (await request.json()) as { adventureName: string }
      issuedNames.push(input)
      if (input.adventureName === '모험단2') {
        return HttpResponse.json(
          {
            error: {
              code: 'VERIFICATION_ISSUE_LIMIT',
              message: '인증 요청 한도를 모두 사용했습니다.'
            }
          },
          { status: 429, headers: { 'Retry-After': '30' } }
        )
      }

      return HttpResponse.json({ challenge })
    }),
    http.post(
      `${SITE_API_URL}/account/adventure-verifications/${CHALLENGE_ID}/confirm`,
      async ({ request }) => {
        confirmations.push(await request.json())
        if (confirmations.length === 1) {
          return HttpResponse.json(
            {
              error: {
                code: 'VERIFICATION_EQUIPMENT_MISMATCH',
                message: '지정한 장비 부위를 해제했는지 확인해 주세요.'
              },
              challenge: {
                ...challenge,
                remainingAttempts: 9,
                nextAttemptAt: new Date(Date.now() + 1000).toISOString()
              }
            },
            { status: 409 }
          )
        }

        return HttpResponse.json({ adventureId: '31', adventureName: '모험단1' })
      }
    )
  )

  await openAccountPath('/adventures')
  await waitForPath('/account/adventure-verification')
  await vi.waitFor(() => {
    expect(container.querySelector('main h1')?.textContent).toBe('모험단 연동')
    expect(
      container.querySelector('main > .site-panel-fill .section-title-count')?.textContent
    ).toBe('0 / 10')
  })
  const initialFormText = container.querySelector('main form')!.textContent
  expect(initialFormText).not.toContain('대상 추첨')
  expect(initialFormText).not.toContain('장비 해제')
  expect(initialFormText).not.toContain('수동 확인')
  await typeAccountInput('모험단명 입력', '모험단2')
  await clickText('main button', '인증 시작')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
      '인증 요청 한도를 모두 사용했습니다.'
    )
  )
  expect(container.querySelector<HTMLButtonElement>('main button[type="submit"]')?.disabled).toBe(
    true
  )

  await typeAccountInput('모험단명 입력', '모험단1')
  await clickText('main button', '인증 시작')
  await vi.waitFor(() =>
    expect(container.querySelector('main h1')?.textContent).toBe('모험단 인증')
  )
  const form = container.querySelector('main > .site-panel-fill form')!
  expect(form.querySelector('input')).toBeNull()
  expect(form.textContent).toContain('캐릭터1')
  expect(form.textContent).toContain('카인')
  expect(form.textContent).toContain('웨펀마스터')
  expect(form.textContent).not.toContain('眞')
  expect(form.textContent).toContain('136,647')
  const portrait = form.querySelector('img')
  expect(portrait?.getAttribute('src')).toBe(
    'https://img-api.neople.co.kr/df/servers/cain/characters/story-character-1?zoom=1'
  )
  expect(portrait?.style).toMatchObject({ left: '-192.5%', top: '-177.5%', width: '500%' })
  const equipment = form.querySelector('strong:has(img)')!
  expect(equipment.textContent).toBe('벨트')
  expect(equipment.querySelector('img')?.getAttribute('src')).toBe(
    `https://img-api.neople.co.kr/df/items/${challenge.itemId}`
  )
  expect(issuedNames).toEqual([
    { accountId: '1', adventureName: '모험단2' },
    { accountId: '1', adventureName: '모험단1' }
  ])

  expect(confirmations).toEqual([])
  await clickText('main button', '확인')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
      '지정한 장비 부위를 해제했는지 확인해 주세요.'
    )
  )
  expect(container.querySelector('main')?.textContent).toContain('남은 확인 9 / 10회')
  expect(container.querySelector<HTMLButtonElement>('main button[type="submit"]')?.disabled).toBe(
    true
  )

  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000)
  })
  expect(container.querySelector<HTMLButtonElement>('main button[type="submit"]')?.disabled).toBe(
    false
  )
  expect(confirmations).toEqual([{ accountId: '1' }])
  await clickText('main button', '확인')
  await vi.waitFor(() =>
    expect(container.querySelector('main > .site-panel-fill h1')?.textContent).toBe(
      '모험단 인증 완료'
    )
  )
  expect(confirmations).toEqual([{ accountId: '1' }, { accountId: '1' }])
})

it('로그인 전 계정 화면은 본문에 Discord 로그인 버튼을 두고 헤더의 아이콘 오른쪽에 로그인 라벨을 둔다', async () => {
  await openAccountPath('/account')
  await vi.waitFor(() =>
    expect(container.querySelector('main h1')?.textContent).toBe('로그인이 필요합니다.')
  )
  const selector = 'a[href^="/api/auth/discord/start"]'
  const contentLink = container.querySelector<HTMLAnchorElement>(`main ${selector}`)!
  expect(contentLink.textContent).toBe('Discord로 로그인')
  expect(new URL(contentLink.href).searchParams.get('returnTo')).toBe('/account')

  const headerLinks = [
    ...container.querySelectorAll<HTMLAnchorElement>(
      `header.site-account-bar ${selector}, header.site-mobile-header ${selector}`
    )
  ]
  expect(headerLinks).toHaveLength(2)
  for (const link of headerLinks) {
    expect(link.textContent).toBe('로그인')
    expect(link.getAttribute('aria-label')).toBe('Discord로 로그인')
    expect(link.title).toBe('Discord로 로그인')
    expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(link.lastChild?.textContent).toBe('로그인')
    expect(link.href).toBe(contentLink.href)
  }
})

it('계정 화면에서 로그아웃과 회원탈퇴를 나란히 두고 확인한 뒤에만 탈퇴 요청을 보낸다', async () => {
  let account: typeof FIRST_ACCOUNT | null = FIRST_ACCOUNT
  const withdrawals: unknown[] = []
  server.use(
    http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account })),
    http.get(`${SITE_API_URL}/account/adventures`, () =>
      HttpResponse.json({
        adventures: [
          {
            adventureId: '31',
            adventureName: '모험단1',
            alias: '본계정',
            needsVerification: false,
            color: 'blue',
            defaultVisible: true,
            defaultWeekly: true
          }
        ]
      })
    ),
    http.post(`${SITE_API_URL}/auth/account/delete`, async ({ request }) => {
      withdrawals.push(await request.json())
      account = null

      return new HttpResponse(null, { status: 204 })
    })
  )

  await openAccountPath('/account')
  await vi.waitFor(() => expect(container.querySelector('main')?.textContent).toContain('모험단1'))
  const settings = container.querySelector('main')!
  expect(settings.querySelector('h1')?.textContent).toBe('계정 설정')
  expect(settings.querySelector('[data-clarity-mask="true"].truncate')?.textContent).toBe(
    FIRST_PROFILE.displayName
  )
  expect(settings.textContent).not.toContain('본계정')
  expect(settings.textContent).not.toContain('Discord 연결됨')
  expect(settings.textContent).not.toContain('마지막 활동 기준 30일 유지')
  expect(settings.textContent).not.toContain('연동 권한, 개인 설정 삭제, 숨김 상태 유지')
  expect(settings.querySelector('.section-title-count')).toBeNull()
  expect([...settings.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
    '연동한 모험단'
  ])
  const add = settings.querySelector('a[href="/account/adventure-verification"]')!
  expect(add.textContent).toBe('추가하기')
  expect(add.querySelector('svg')).toBeNull()

  const actions = [...settings.querySelectorAll('button')]
  expect(actions.map(({ textContent }) => textContent)).toEqual(['로그아웃', '회원탈퇴'])
  expect(actions[0]?.parentElement).toBe(actions[1]?.parentElement)
  await clickText('main button', '회원탈퇴')
  const confirmation = document.body.querySelector('[role="alertdialog"]')!
  expect(confirmation.textContent).toContain('회원 탈퇴하시겠습니까?')
  expect(withdrawals).toEqual([])
  const proceed = [...confirmation.querySelectorAll('button')].find(
    ({ textContent }) => textContent === '회원 탈퇴'
  )!
  await act(async () => proceed.click())
  await waitForPath('/adventures')
  expect(withdrawals).toEqual([{ accountId: '1' }])
})

it('다른 계정으로 바뀌거나 로그아웃하면 이전 모험단이 사라지고 새 계정 ID를 조회와 로그아웃에 사용한다', async () => {
  let account: typeof FIRST_ACCOUNT | null = FIRST_ACCOUNT
  const logoutRequests: unknown[] = []
  const listIds: (string | null)[] = []
  server.use(
    http.get(`${SITE_API_URL}/auth/session`, () => HttpResponse.json({ account })),
    http.get(`${SITE_API_URL}/account/adventures`, ({ request }) => {
      const accountId = request.headers.get('X-DFragon-Account-Id')
      listIds.push(accountId)

      return HttpResponse.json({
        adventures: [
          {
            adventureId: accountId,
            adventureName: accountId === '1' ? '이전 모험단' : '새 모험단',
            needsVerification: false,
            color: 'blue',
            defaultVisible: true,
            defaultWeekly: true
          }
        ]
      })
    }),
    http.post(`${SITE_API_URL}/auth/logout`, async ({ request }) => {
      logoutRequests.push(await request.json())
      account = null

      return new HttpResponse(null, { status: 204 })
    })
  )

  await openAccountPath('/account')
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('이전 모험단')
  )
  account = SECOND_ACCOUNT
  await returnToTab()
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('새 모험단')
  )
  expect(container.querySelector('main')?.textContent).not.toContain('이전 모험단')
  expect(listIds).toEqual(['1', '2'])

  await clickText('main button', '로그아웃')
  await waitForPath('/adventures')
  await vi.waitFor(() => expect(mainSearchBox()).not.toBeNull())
  expect(currentMenu()).toBe('내 모험단')
  expect(container.textContent).not.toContain('새 모험단')
  expect(container.textContent).not.toContain('프로필2')
  expect(logoutRequests).toEqual([{ accountId: '2' }])
})

// 세트 id는 웹의 줄임말 표에 있는 게임 값이다.
const FAIRY_SET = '4ee7bd5912cda6e2a24c1f36d5202b46'
const ONYX_SET = '11f7d203a05ea6f13300c0facb39f11e'

function equipmentCharacter(serverId: 'cain' | 'siroco', name: string) {
  return {
    serverId,
    characterId: `${serverId}-character`,
    characterName: name,
    adventureName: '합성 모험단',
    level: 115,
    jobId: null,
    jobGrowId: null,
    jobName: null,
    jobGrowName: null,
    fame: 1000,
    guildId: null,
    guildName: null,
    role: null,
    equipment: [],
    oaths: []
  }
}

function serveEquipment(): void {
  const cainCharacter = equipmentCharacter('cain', '카인캐릭터')
  const sirocoCharacter = equipmentCharacter('siroco', '시로코캐릭터')

  server.use(
    http.get(`${SITE_API_URL}/account/adventures/31/equipment`, ({ request }) => {
      const query = new URL(request.url).searchParams
      const serverId = query.get('server') === 'siroco' ? 'siroco' : 'cain'
      const setItemId = query.get('set') === FAIRY_SET ? FAIRY_SET : ONYX_SET
      const cainCharacters = serverId === 'cain' ? [cainCharacter] : []
      const sirocoCharacters = serverId === 'siroco' ? [sirocoCharacter] : []

      return HttpResponse.json({
        adventureName: '합성 모험단',
        sets: [
          { setItemId: ONYX_SET, setItemName: '칠흑의 정화 세트' },
          { setItemId: FAIRY_SET, setItemName: '소울 페어리 세트' }
        ],
        servers: [
          { serverId: 'cain', characters: cainCharacters },
          { serverId: 'siroco', characters: sirocoCharacters }
        ],
        selected: { serverId, setItemId }
      })
    })
  )
}

function adventureTabs(): [string | null, string | null][] {
  return [...container.querySelectorAll('nav[aria-label="모험단"] a')].map((link) => [
    link.textContent,
    link.getAttribute('aria-current')
  ])
}

function equipmentNames(): (string | null)[] {
  return [...container.querySelectorAll('section[aria-label="장비"] table tbody tr a')].map(
    (link) => link.textContent
  )
}

function pressedChip(group: string): string | null | undefined {
  return container.querySelector(
    `[role="group"][aria-label="${group}"] button[aria-pressed="true"]`
  )?.textContent
}

async function clickText(selector: string, text: string): Promise<void> {
  const target = [...container.querySelectorAll<HTMLElement>(selector)].find(
    (element) => element.textContent === text
  )!
  await act(async () => target.click())
}

async function selectAuctionOrb(dungeon: string, name: string): Promise<void> {
  const buttons = container.querySelectorAll<HTMLButtonElement>(
    `main [data-dungeon="${dungeon}"] button`
  )
  const button = [...buttons].find((item) => item.textContent?.startsWith(name))
  expect(button).toBeDefined()
  await act(async () => button?.click())
}

async function waitForAuctionPreview(): Promise<void> {
  await vi.waitFor(() =>
    expect(container.querySelector('main .auction-orbs-summary')?.textContent).toContain(
      '제6사도 디레지에 보주'
    )
  )
  expect(container.querySelector('main table')).toBeNull()
}

it('모험단 화면의 장비 탭을 누르면 장비 주소로 가고, 세트와 서버를 바꾸면 주소에 남아 다시 열어도 같은 표를 보인다', async () => {
  serveAdventure()
  serveEquipment()
  window.history.replaceState(null, '', `/adventures/owned/31`)
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() =>
    expect(adventureTabs()).toEqual([
      ['활동', 'page'],
      ['장비', null],
      ['타임라인', null]
    ])
  )

  await clickText('nav[aria-label="모험단"] a', '장비')
  await waitForPath(`/adventures/owned/31/equipment`)
  await vi.waitFor(() => expect(equipmentNames()).toEqual(['카인캐릭터']))
  expect(adventureTabs()).toEqual([
    ['활동', null],
    ['장비', 'page'],
    ['타임라인', null]
  ])
  expect(pressedChip('세트')).toBe('칠흑')

  await clickText('[role="group"][aria-label="세트"] button', '페어리')
  await clickText('[role="group"][aria-label="서버"] button', '시로코')
  await vi.waitFor(() =>
    expect(new URLSearchParams(window.location.search)).toEqual(
      new URLSearchParams({ server: 'siroco', set: FAIRY_SET })
    )
  )
  await vi.waitFor(() => expect(equipmentNames()).toEqual(['시로코캐릭터']))

  const address = `${window.location.pathname}${window.location.search}`
  await act(async () => root.unmount())
  root = createRoot(container)
  window.history.replaceState(null, '', address)
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(equipmentNames()).toEqual(['시로코캐릭터']))
  expect(pressedChip('서버')).toBe('시로코')
  expect(pressedChip('세트')).toBe('페어리')
})

it('활동 탭의 갱신을 누르면 받아 둔 장비 조회도 다시 받는다', async () => {
  serveAdventure()
  serveEquipment()
  const equipmentPath = `/adventures/owned/31/equipment`
  window.history.replaceState(null, '', equipmentPath)
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() => expect(equipmentNames()).toEqual(['카인캐릭터']))

  await clickText('nav[aria-label="모험단"] a', '활동')
  await waitForPath(`/adventures/owned/31`)
  await vi.waitFor(() =>
    expect(container.querySelector('main h1')?.textContent).toBe('합성 모험단')
  )
  await clickText('main button', '갱신')
  await vi.waitFor(() => {
    const refresh = [...container.querySelectorAll<HTMLButtonElement>('main button')].find(
      (button) => button.textContent === '갱신'
    )
    expect(refresh?.textContent).toBe('갱신')
    expect(refresh?.disabled).toBe(true)
  })
  await clickText('nav[aria-label="모험단"] a', '장비')

  await vi.waitFor(() => expect(requestedPaths('/account/adventures/31/equipment')).toHaveLength(2))
  expect(requestedPaths('/account/adventures/31/refresh')).toHaveLength(2)
})

it('컨텐츠를 고른 예전 클리어 주소는 기록을 늘리지 않고 같은 컨텐츠 묶음과 단계, 주의 상세 주소로 바꾼다', async () => {
  server.use(http.get('*/closed/archive/clears.v1.json', failure))
  window.history.replaceState(null, '', '/clears?content=nabel-hard&week=2026-11-05')
  const historyLength = window.history.length
  await act(async () => root.render(<WebApp host={host} />))

  await waitForPath('/clears/nabel')
  expect(window.location.search).toBe('?stage=hard&week=2026-11-05')
  expect(window.history.length).toBe(historyLength)
})

it('컨텐츠 id로 연 클리어 상세 주소는 컨텐츠 묶음 주소와 단계 query로 바꾼다', async () => {
  server.use(http.get('*/closed/archive/clears.v1.json', failure))
  window.history.replaceState(null, '', '/clears/michaela-normal?week=2026-11-05')
  await act(async () => root.render(<WebApp host={host} />))

  await waitForPath('/clears/michaela')
  expect(window.location.search).toBe('?stage=normal&week=2026-11-05')
})

function serveClears(): void {
  const week = {
    weekStart: '2026-11-05',
    closed: true,
    collectedAt: '2026-11-11T22:00:00.000Z',
    population: 1000,
    adventurePopulation: null,
    minFame: 104292,
    cleared: 50,
    newlyCleared: null,
    ratios: [{ ratio: null, cleared: 50 }]
  }
  const header = {
    id: 'michaela-hard',
    kind: 'raid',
    name: '무너진 성자 미카엘라 (하드)',
    releasedAt: '2026-08-05T21:00:00.000Z',
    entryFame: 104292,
    latest: true
  }
  const detail = {
    ...header,
    week,
    jobs: [],
    adventures: [],
    weeklyClears: [],
    fameBands: [],
    weekOverWeek: null,
    weekMoves: null,
    streaks: null,
    scoreBands: { equipment: [], buff: [] },
    scoreBandMinPopulation: 0,
    weekdays: [],
    hours: []
  }
  const overview = { weekStart: '2026-11-05', contents: [], weekdays: [], hours: [] }
  server.use(
    http.get('*/closed/archive/clears.v1.json', () =>
      HttpResponse.json({ contents: [{ ...header, weeks: [week] }], legions: [] })
    ),
    http.get('*/closed/archive/overview-2026-11-05.v1.json', () => HttpResponse.json(overview)),
    http.get('*/closed/archive/michaela-hard-2026-11-05.v1.json', () => HttpResponse.json(detail))
  )
}

it('클리어 집계 주소를 직접 열면 통계 탭 없이 마감 주의 아카이브를 보여 준다', async () => {
  serveClears()
  window.history.replaceState(null, '', '/clears')
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => {
    expect(requested.map(({ pathname }) => pathname)).toContain(
      '/closed/archive/overview-2026-11-05.v1.json'
    )
    expect(requested.some(({ pathname }) => pathname.startsWith('/api/stats/clears'))).toBe(false)
    expect(currentMenu()).toBe('아카이브')
    expect(container.querySelector('h1')?.parentElement?.textContent).toContain('아카이브')
  })
  expectArchiveMenu()
  expect(window.location.pathname).toBe('/clears')
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
})

it('클리어 상세에서 고른 콘텐츠 카드를 다시 누르면 같은 주의 개요로 돌아간다', async () => {
  serveClears()
  window.history.replaceState(null, '', '/clears/michaela?week=2026-11-05')
  await act(async () => root.render(<WebApp host={host} />))

  const selected = await vi.waitFor(() => {
    const card = container.querySelector('nav[aria-label="컨텐츠"] button[aria-pressed="true"]')
    expect(card).not.toBeNull()

    return card!
  })
  await act(async () => {
    selected.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })

  await waitForPath('/clears')
  expect(window.location.search).toBe('?week=2026-11-05')
})

it('공유한 클리어 개요 주소에서 고른 주와 브라우저 기록을 유지한다', async () => {
  serveClears()
  window.history.replaceState(null, '', '/clears?week=2026-11-05')
  const historyLength = window.history.length
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() =>
    expect(archiveRequests()).toContain('/closed/archive/overview-2026-11-05.v1.json')
  )
  expect(window.location.pathname).toBe('/clears')
  expect(window.location.search).toBe('?week=2026-11-05')
  expect(window.history.length).toBe(historyLength)
})

it('사이트 메뉴로 아카이브를 열면 기록 네 종류의 링크를 보여 준다', async () => {
  await act(async () => root.render(<WebApp host={host} />))
  await openMoreMenu()
  const archive = await vi.waitFor(() => {
    const link = siteMenu().querySelector<HTMLAnchorElement>('a[href="/archive"]')
    expect(link).not.toBeNull()

    return link!
  })
  await act(async () => archive.click())
  await waitForPath('/archive')
  expect(currentMenu()).toBe('아카이브')
  expect(
    [...container.querySelectorAll<HTMLAnchorElement>('main a')].map((link) => link.pathname)
  ).toEqual(['/clears', '/clears/closed/nightmare', '/stats/jobs', '/stats/skills-before-after'])
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
})

it.each(['/clears/astaroth', '/clears/engraved-nightmare-2'])(
  '공유한 %s에서 2차의 주차를 유지하고 1차 랭킹으로 전환한다',
  async (path) => {
    server.use(
      ...clearStatsHandlers.nightmare,
      nightmareRankingHandlers.ranking,
      statsSettingsHandler()
    )
    window.history.replaceState(null, '', `${path}?week=2026-12-03`)
    await act(async () => root.render(<WebApp host={host} />))

    await waitForPath('/clears/closed/nightmare')
    await vi.waitFor(() =>
      expect(archiveRequests()).toContain('/closed/archive/engraved-nightmare-2-2026-12-03.v1.json')
    )
    expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
      tab: '2',
      week: '2026-12-03'
    })
    expect(currentMenu()).toBe('아카이브')
    const tabs = [...container.querySelectorAll<HTMLElement>('main [role="tab"]')]
    const first = tabs.find((tab) => tab.textContent === '1차')!
    expect(tabs.find((tab) => tab.textContent === '2차')?.getAttribute('aria-selected')).toBe(
      'true'
    )
    await act(async () => first.click())
    await vi.waitFor(() => expect(archiveRequests()).toContain('/closed/nightmare/ranking.v1.json'))
    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(new URLSearchParams(window.location.search).has('tab')).toBe(false)

    const summary = container.querySelector('section[aria-label="클리어 요약"]')!
    const previousWeek = [...summary.querySelectorAll('button')].find(
      (button) => button.textContent === '3주차'
    )!
    await act(async () => previousWeek.click())
    await vi.waitFor(() => {
      expect(window.location.search).toBe('?week=2026-11-19')
      expect(summary.textContent).toContain('클리어 캐릭터360')
    })
    expect(requested.some(({ pathname }) => pathname.startsWith('/api/stats/clears'))).toBe(false)
  }
)

it.each(['unknown', 'buff'])('캐릭터 주소의 tab=%s는 장비 탭을 연다', async (tab) => {
  serveDetail()
  window.history.replaceState(null, '', `${DETAIL_PATH}?tab=${tab}`)
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(selectedTab()).toBe('장비'))
})

it('없는 주소 화면에서는 Alt+방향키를 브라우저의 뒤로, 앞으로 가기에 넘긴다', async () => {
  window.history.replaceState(null, '', '/guide')
  await act(async () => root.render(<WebApp host={host} />))
  const event = new KeyboardEvent('keydown', {
    key: 'ArrowLeft',
    altKey: true,
    bubbles: true,
    cancelable: true
  })

  homeLink().dispatchEvent(event)

  expect(event.defaultPrevented).toBe(false)
})

async function typeSeatName(seat: HTMLTableRowElement, name: string): Promise<HTMLInputElement> {
  const input = seat.querySelector<HTMLInputElement>('input[aria-label$="번 캐릭터 이름"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  return input
}

it('멀티서치 전체 비우기는 파티와 공대의 검색 결과, 입력 중인 이름과 고정 스냅샷을 함께 지운다', async () => {
  const row = { ...candidateRow('캐릭터1', 'cain', 'story-1', 120000), adventureName: '모험단1' }
  server.use(
    http.get(`${API_BASE_URL}/characters/candidates`, () => HttpResponse.json({ rows: [row] })),
    http.get(`${API_BASE_URL}/characters/cain/story-1/card`, () =>
      HttpResponse.json({ summary: null })
    )
  )
  await act(async () => root.render(<WebApp host={host} />))
  await shareGameWindow()
  const pin = () =>
    container.querySelector<HTMLButtonElement>('button[aria-label$="모험단 순번 스냅샷"]')!

  async function fillAndPin(): Promise<void> {
    const input = await typeSeatName(seats()[0], row.characterName)
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    )
    await vi.waitFor(() => expect(seats()[0].textContent).toContain('모험단1'))
    await act(async () => pin().click())
    expect(pin().getAttribute('aria-pressed')).toBe('true')
    await typeSeatName(seats()[1], '입력중')
    expect(nameOf(seats()[1])).toBe('입력중')
  }

  function expectEmpty(count: number): void {
    expect(seats().map(nameOf)).toEqual(Array(count).fill(''))
    expect(seats()[0].textContent).not.toContain('모험단1')
    expect(pin().getAttribute('aria-pressed')).toBe('false')
    expect(pin().disabled).toBe(true)
  }

  await fillAndPin()
  await clickText('[role="tab"]', '공대')
  await fillAndPin()
  await clickText('button', '전체 비우기')
  expectEmpty(12)
  await clickText('[role="tab"]', '파티')
  expectEmpty(4)
})

it('멀티서치에서 로그인과 푸터 링크는 새 탭을 열고 사이트 메뉴는 현재 탭에서 이동한다', async () => {
  await act(async () => root.render(<WebApp host={host} />))
  const selectors = [
    'header.site-account-bar a[href^="/api/auth/discord/start"]',
    'footer a[href="/notices"]',
    'footer a[href="/blog"]',
    'footer a[href="/terms"]',
    'footer a[href="/privacy"]',
    'footer a[href="/"]'
  ]
  for (const selector of selectors) {
    const link = container.querySelector<HTMLAnchorElement>(selector)!
    expect(link.target).toBe('_blank')
    expect(link.relList.contains('noopener')).toBe(true)
  }
  expect(beforeUnloadIsBlocked()).toBe(false)
  await openSearchFromMenu()
  for (const selector of selectors) {
    expect(container.querySelector<HTMLAnchorElement>(selector)?.target).toBe('')
  }
})

it.each(['party', 'raid'] as const)(
  '화면 공유 없이 %s 인식 중에도 뒤로 가기를 취소할 수 있고 전체 비우기 뒤에는 바로 이동한다',
  async (mode) => {
    window.history.replaceState(null, '', '/')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const readFrame = vi
      .spyOn(host[mode], 'readCaptureFrame')
      .mockReturnValue(new Promise<never>(() => {}))
    useSearchModeStore.setState({ searchMode: mode })
    await act(async () => root.render(<WebApp host={host} />))
    await openLabMultisearch()
    expect(beforeUnloadIsBlocked()).toBe(false)
    await act(async () => pasteImage())
    await vi.waitFor(() => expect(readFrame).toHaveBeenCalledOnce())
    expect(beforeUnloadIsBlocked()).toBe(true)
    expectHeaderBrandTargets('')

    await act(async () => window.history.back())
    await vi.waitFor(() =>
      expect(confirm).toHaveBeenCalledExactlyOnceWith('멀티서치를 벗어나시겠습니까?')
    )
    await waitForPath('/lab/multisearch')
    await clickText('button', '전체 비우기')
    expect(beforeUnloadIsBlocked()).toBe(false)
    await act(async () => window.history.back())
    await waitForPath('/')
    expect(confirm).toHaveBeenCalledOnce()
  }
)

it('멀티서치에서 고친 이름과 맞바꾼 자리는 메인 화면에 다녀와도 남는다', async () => {
  await act(async () => root.render(<WebApp host={host} />))
  await shareGameWindow()
  await typeSeatName(seats()[0], '남는이름')
  await act(async () =>
    seats()[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })
    )
  )
  const before = seats().map(nameOf)
  expect(before).not.toEqual(['남는이름', '', '', ''])
  expect(before).toContain('남는이름')

  await openSearchFromMenu()
  expect(seats()).toHaveLength(0)
  await act(async () => window.history.back())
  await waitForPath('/lab/multisearch')

  await vi.waitFor(() => expect(seats().map(nameOf)).toEqual(before))
})

it('화면 공유는 메인 화면에 다녀와도 연결된 채 남고, 다른 화면에서 공유를 멈추면 돌아왔을 때 연결 전이다', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  // jsdom에는 화면 공유와 video 재생이 없어 getDisplayMedia가 돌려주는 track과 stream만 흉내 낸다.
  const track = Object.assign(new EventTarget(), { label: 'Dungeon & Fighter', stop: vi.fn() })
  vi.stubGlobal('navigator', {
    mediaDevices: { getDisplayMedia: vi.fn(async () => ({ getVideoTracks: () => [track] })) }
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  await act(async () => root.render(<WebApp host={host} />))
  const chip = (): HTMLButtonElement =>
    container.querySelector<HTMLButtonElement>('button[aria-label^="화면 공유"]')!
  await act(async () => chip().click())
  await vi.waitFor(() =>
    expect(chip().getAttribute('aria-label')).toBe('화면 공유 중지, 게임 연결됨')
  )

  expectHeaderBrandTargets('_blank')
  expect(beforeUnloadIsBlocked()).toBe(true)
  await openSearchFromMenu()
  expectHeaderBrandTargets('')
  expect(confirm).not.toHaveBeenCalled()
  expect(beforeUnloadIsBlocked()).toBe(false)
  await act(async () => window.history.back())
  await waitForPath('/lab/multisearch')
  await vi.waitFor(() =>
    expect(chip().getAttribute('aria-label')).toBe('화면 공유 중지, 게임 연결됨')
  )

  await act(async () => window.history.forward())
  await waitForPath('/')
  expect(confirm).toHaveBeenCalledExactlyOnceWith('멀티서치를 벗어나시겠습니까?')
  await act(async () => track.dispatchEvent(new Event('ended')))
  await act(async () => window.history.back())
  await waitForPath('/lab/multisearch')

  await vi.waitFor(() => expect(chip().getAttribute('aria-label')).toBe('화면 공유, 게임 연결'))
  expectHeaderBrandTargets('')
  expect(beforeUnloadIsBlocked()).toBe(false)
  expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.noSource)
})

it('다른 화면에서 붙여 넣은 이미지는 회차를 시작하지 않는다', async () => {
  server.use(labItemsHandlers.items, ...enchantOptionsHandlers.options())
  window.history.replaceState(null, '', '/lab/enchants')
  await act(async () => root.render(<WebApp host={host} />))

  await act(async () => pasteImage())
  await openLabMultisearch()

  expect(decodeBrowserImage).not.toHaveBeenCalled()
  expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.noSource)
})

it('문서 전체의 드래그를 막지 않는다', async () => {
  await act(async () => root.render(<WebApp host={host} />))
  const event = new Event('dragstart', { bubbles: true, cancelable: true })

  document.body.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(false)
})

it('창을 고르기 전에는 붙여넣기 안내를 보이고, 이미지를 붙여 넣으면 지금 화면의 회차가 웹 문구로 진행된다', async () => {
  await act(async () => root.render(<WebApp host={host} />))
  expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.noSource)

  await act(async () => pasteImage())

  // jsdom에는 Worker가 없어 OCR 준비 실패로 끝나므로 그 웹 문구까지 확인한다.
  await vi.waitFor(async () =>
    expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.ocrPrepareFailed)
  )
  expect(decodeBrowserImage).toHaveBeenCalledExactlyOnceWith(expect.any(File))
})

it('멀티서치 자리 행의 Alt+방향키는 브라우저에 넘기지 않고 이름 칸에서는 막지 않는다', async () => {
  await act(async () => root.render(<WebApp host={host} />))
  await shareGameWindow()
  const seat = container.querySelector<HTMLElement>('tr[aria-label*="번 자리"]')!
  const nameField = seat.querySelector('input[aria-label$="번 캐릭터 이름"]')!

  const onSeat = new KeyboardEvent('keydown', {
    key: 'ArrowLeft',
    altKey: true,
    bubbles: true,
    cancelable: true
  })
  seat.dispatchEvent(onSeat)
  const onNameField = new KeyboardEvent('keydown', {
    key: 'ArrowLeft',
    altKey: true,
    bubbles: true,
    cancelable: true
  })
  nameField.dispatchEvent(onNameField)

  expect(onSeat.defaultPrevented).toBe(true)
  expect(onNameField.defaultPrevented).toBe(false)
})

it('공대 화면에서 붙여 넣으면 공대 회차가 host의 공대 프레임 읽기로 시작된다', async () => {
  vi.mocked(readRaidWindowTemplates).mockRejectedValue(new Error('no templates'))
  useSearchModeStore.setState({ searchMode: 'raid' })
  const readRaidFrame = vi.spyOn(host.raid, 'readCaptureFrame')
  const readPartyFrame = vi.spyOn(host.party, 'readCaptureFrame')
  await act(async () => root.render(<WebApp host={host} />))
  expect(container.querySelector('section[aria-label="멀티서치 시작"]')).not.toBeNull()

  await act(async () => pasteImage())
  await vi.waitFor(() => expect(seats()).toHaveLength(12))

  // 템플릿을 받지 못하면 공대 프레임 읽기가 거절돼 그 회차가 웹의 읽기 실패 문구로 끝난다.
  await vi.waitFor(async () => expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.disconnected))
  expect(readRaidFrame).toHaveBeenCalledOnce()
  expect(readPartyFrame).not.toHaveBeenCalled()
  readRaidFrame.mockRestore()
  readPartyFrame.mockRestore()
})

it('게임 연결 칩으로 던파 창을 공유하면 캡처 버튼이 공유 화면을 읽고, 공유를 멈추면 연결 전으로 돌아간다', async () => {
  // jsdom에는 화면 공유와 video 재생이 없어 getDisplayMedia가 돌려주는 track과 stream만 흉내 낸다.
  const track = Object.assign(new EventTarget(), { label: 'Dungeon & Fighter', stop: vi.fn() })
  vi.stubGlobal('navigator', {
    mediaDevices: { getDisplayMedia: vi.fn(async () => ({ getVideoTracks: () => [track] })) }
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  await act(async () => root.render(<WebApp host={host} />))
  const chip = (): HTMLButtonElement =>
    container.querySelector<HTMLButtonElement>('button[aria-label^="화면 공유"]')!
  const captureButton = (): HTMLButtonElement =>
    container.querySelector<HTMLButtonElement>('button[aria-label^="파티 캡처"]')!
  expect(chip().getAttribute('aria-label')).toBe('화면 공유, 게임 연결')
  expect(chip().textContent).toBe('화면 공유')
  expect(captureButton().disabled).toBe(true)

  await act(async () => chip().click())

  await vi.waitFor(() =>
    expect(chip().getAttribute('aria-label')).toBe('화면 공유 중지, 게임 연결됨')
  )
  expect(chip().textContent).toBe('게임 연결됨')
  expect(captureButton().disabled).toBe(false)
  expectHeaderBrandTargets('_blank')

  await act(async () => captureButton().click())

  await vi.waitFor(() =>
    expect(decodeBrowserImage).toHaveBeenCalledExactlyOnceWith(expect.any(HTMLVideoElement))
  )

  await act(async () => track.dispatchEvent(new Event('ended')))

  await vi.waitFor(() => expect(chip().getAttribute('aria-label')).toBe('화면 공유, 게임 연결'))
  expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.noSource)
  expect(captureButton().disabled).toBe(true)
  expectHeaderBrandTargets('')
  await openHome()
})

it('공유가 연결된 동안 게임 연결 칩을 누르면 창 공유를 다시 요청하지 않고 공유를 끊으며, 끊은 뒤 다시 공유할 수 있다', async () => {
  // jsdom에는 화면 공유와 video 재생이 없어 getDisplayMedia가 돌려주는 track과 stream만 흉내 낸다.
  const track = Object.assign(new EventTarget(), { label: 'Dungeon & Fighter', stop: vi.fn() })
  const getDisplayMedia = vi.fn(async () => ({ getVideoTracks: () => [track] }))
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  await act(async () => root.render(<WebApp host={host} />))
  const chip = (): HTMLButtonElement =>
    container.querySelector<HTMLButtonElement>('button[aria-label^="화면 공유"]')!
  const captureButton = (): HTMLButtonElement =>
    container.querySelector<HTMLButtonElement>('button[aria-label^="파티 캡처"]')!
  await act(async () => chip().click())
  await vi.waitFor(() =>
    expect(chip().getAttribute('aria-label')).toBe('화면 공유 중지, 게임 연결됨')
  )
  await act(async () => captureButton().click())
  // jsdom에는 Worker가 없어 회차가 OCR 준비 실패로 끝나므로, 공유가 남은 캡처 실패 칩에서 끊는다.
  await vi.waitFor(() =>
    expect(chip().getAttribute('aria-label')).toBe('화면 공유 중지, 캡처 실패')
  )

  await act(async () => chip().click())

  await vi.waitFor(() => expect(chip().getAttribute('aria-label')).toBe('화면 공유, 게임 연결'))
  expect(chip().textContent).toBe('화면 공유')
  expect(getDisplayMedia).toHaveBeenCalledOnce()
  expect(track.stop).toHaveBeenCalledOnce()
  expect(await captureStatus()).toBe(WEB_CAPTURE_TEXTS.noSource)
  expect(captureButton().disabled).toBe(true)
  expectHeaderBrandTargets('')

  await act(async () => chip().click())

  await vi.waitFor(() =>
    expect(chip().getAttribute('aria-label')).toBe('화면 공유 중지, 게임 연결됨')
  )
  expect(getDisplayMedia).toHaveBeenCalledTimes(2)
  await act(async () => host.party.selectCaptureSource(''))
})

it('host의 시작 신호를 받으면 지금 화면의 회차를 시작하고 화면은 바꾸지 않으며, 다른 화면의 신호와 진행 중의 신호는 무시한다', async () => {
  const readPartyFrame = vi
    .spyOn(host.party, 'readCaptureFrame')
    .mockReturnValue(new Promise(() => undefined))
  const { watchedHost, sendAutoRound, setWatchedScreen } = hostWithAutoRound()
  await act(async () => root.render(<WebApp host={watchedHost} />))
  expect(setWatchedScreen).toHaveBeenLastCalledWith({ kind: 'party', roundRunning: false })

  let started = true
  await act(async () => {
    started = sendAutoRound({ kind: 'raid' })
  })
  expect(started).toBe(false)
  expect(readPartyFrame).not.toHaveBeenCalled()

  await act(async () => {
    started = sendAutoRound({ kind: 'party' })
  })
  expect(started).toBe(true)
  await vi.waitFor(() => expect(readPartyFrame).toHaveBeenCalledOnce())
  expect(useSearchModeStore.getState().searchMode).toBe('party')
  expect(setWatchedScreen).toHaveBeenLastCalledWith({ kind: 'party', roundRunning: true })

  await act(async () => {
    started = sendAutoRound({ kind: 'party' })
  })
  expect(started).toBe(false)
  expect(readPartyFrame).toHaveBeenCalledOnce()
  readPartyFrame.mockRestore()
})

it('공대 화면에서 공대 신호를 받으면 공대 회차가 host의 공대 프레임 읽기로 시작된다', async () => {
  useSearchModeStore.setState({ searchMode: 'raid' })
  const readRaidFrame = vi
    .spyOn(host.raid, 'readCaptureFrame')
    .mockReturnValue(new Promise(() => undefined))
  const readPartyFrame = vi.spyOn(host.party, 'readCaptureFrame')
  const { watchedHost, sendAutoRound, setWatchedScreen } = hostWithAutoRound()
  await act(async () => root.render(<WebApp host={watchedHost} />))
  expect(setWatchedScreen).toHaveBeenLastCalledWith({ kind: 'raid', roundRunning: false })

  await act(async () => {
    sendAutoRound({ kind: 'raid' })
  })

  await vi.waitFor(() => expect(readRaidFrame).toHaveBeenCalledOnce())
  expect(readPartyFrame).not.toHaveBeenCalled()
  expect(useSearchModeStore.getState().searchMode).toBe('raid')
  readRaidFrame.mockRestore()
  readPartyFrame.mockRestore()
})

it('던파 창을 연결한 동안 칩은 지금 화면의 마을 자동 인식을 안내한다', async () => {
  const track = Object.assign(new EventTarget(), { label: 'Dungeon & Fighter', stop: vi.fn() })
  vi.stubGlobal('navigator', {
    mediaDevices: { getDisplayMedia: vi.fn(async () => ({ getVideoTracks: () => [track] })) }
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  await act(async () => root.render(<WebApp host={host} />))
  const chip = container.querySelector<HTMLButtonElement>('button[aria-label^="화면 공유"]')!

  await act(async () => chip.click())

  await vi.waitFor(async () =>
    expect(await captureStatus()).toBe(WEB_SCREEN_WATCH_TEXTS.party.waiting)
  )
  await act(async () => useSearchModeStore.setState({ searchMode: 'raid' }))
  expect(await captureStatus()).toBe(WEB_SCREEN_WATCH_TEXTS.raid.waiting)
  await act(async () => host.party.selectCaptureSource(''))
})

function candidateRow(
  characterName: string,
  serverId: 'cain' | 'prey',
  characterId: string,
  fame: number | null,
  score: { calculator: 'equipment' | 'buff'; value: number } | null = null
): CharacterCandidate & { score: { calculator: 'equipment' | 'buff'; value: number } | null } {
  const serverName = CHARACTER_SERVER_NAMES[serverId]

  return {
    serverId,
    characterId,
    characterName,
    serverName,
    fame,
    adventureName: null,
    imageUrl: `https://img-api.neople.co.kr/df/servers/${serverId}/characters/${characterId}?zoom=1`,
    jobName: '프리스트(남)',
    jobGrowName: '眞 크루세이더',
    score
  }
}

function serveCharacterSearch(rows: readonly CharacterCandidate[]): void {
  server.use(
    http.get(`${SITE_API_URL}/characters`, () => HttpResponse.json({ rows })),
    http.get(`${SITE_API_URL}/characters/:serverId/:characterId`, failure)
  )
}

function searchRequests(): URL[] {
  return requestedPaths('/characters')
}

function mainSearchBox(): HTMLFormElement {
  return container.querySelector<HTMLFormElement>('main form[role="search"]')!
}

async function chooseScope(label: string, box = mainSearchBox()): Promise<void> {
  await act(async () =>
    box.querySelector<HTMLButtonElement>('button[aria-label="검색 대상"]')!.click()
  )
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (item) => item.textContent === label
  )!
  await act(async () => option.click())
}

async function searchName(name: string, box = mainSearchBox()): Promise<void> {
  const input = box.querySelector<HTMLInputElement>('input[type="search"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => box.requestSubmit())
}

function searchResultCards(): [string | null, string | null][] {
  return [...container.querySelectorAll('main section li > a')].map((card) => [
    card.getAttribute('href'),
    card.textContent
  ])
}

const guestWeekly: PublicAdventureWeekly = {
  adventureId: '31',
  adventureName: '모험단1',
  clearNames: [{ kind: 'raid', name: '디레지에 레이드' }],
  characters: [
    {
      serverId: 'cain',
      characterId: 'public-first',
      characterName: '공개캐릭터1',
      level: 115,
      jobId: 'job',
      jobGrowId: 'grow',
      jobName: '귀검사(남)',
      jobGrowName: '眞 웨펀마스터',
      role: 'dealer',
      fame: 80_000,
      score: null,
      weeklyClears: [{ kind: 'raid', name: '디레지에 레이드' }],
      setupWarnings: [{ kind: 'missingEnchant', slotName: '상의' }]
    },
    {
      serverId: 'cain',
      characterId: 'public-second',
      characterName: '공개캐릭터2',
      level: 115,
      jobId: 'job',
      jobGrowId: 'grow',
      jobName: '귀검사(남)',
      jobGrowName: '眞 웨펀마스터',
      role: 'dealer',
      fame: 90_000,
      score: null,
      weeklyClears: [],
      setupWarnings: []
    }
  ]
}

const guestWeeklyPath = `/public/adventures/${guestWeekly.adventureId}/weekly`
const guestLookupPath = `/public/adventures/by-name/${guestWeekly.adventureName}`
const guestRefreshPath = `/public/adventures/${guestWeekly.adventureId}/refresh`

function guestLookupHandler() {
  return http.get(`${SITE_API_URL}${guestLookupPath}`, () =>
    HttpResponse.json({
      adventureId: guestWeekly.adventureId,
      adventureName: guestWeekly.adventureName,
      hasVisibleCharacters: true
    })
  )
}

function guestRosterRows(): HTMLTableRowElement[] {
  return [
    ...container.querySelectorAll<HTMLTableRowElement>(
      'main table[aria-label="주간 현황"] tbody tr'
    )
  ]
}

function guestRefreshButton(label = '갱신'): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('main header button')].find(
    (button) => button.textContent.trim() === label
  )
}

it('비로그인 내 모험단에서 공개 주간 현황을 조회하고 최근 목록과 주소에서 다시 연다', async () => {
  useRecentAdventureStore.setState({ recentAdventures: [] })
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단2')
  server.use(
    guestLookupHandler(),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () => HttpResponse.json(guestWeekly))
  )
  await openAccountPath('/adventures')
  await vi.waitFor(() => expect(mainSearchBox().querySelector('input')?.value).toBe(''))
  expect(container.querySelector('main .site-empty-search img[alt="DFragon"]')).not.toBeNull()
  expect(requested.some(({ pathname }) => pathname.includes('/public/adventures/'))).toBe(false)

  await searchName(` ${guestWeekly.adventureName} `)
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(new URLSearchParams(window.location.search).get('adventureName')).toBe(
    guestWeekly.adventureName
  )
  expect(mainSearchBox().closest('.site-search-panel')).not.toBeNull()
  expect(guestRosterRows().map((row) => row.querySelector('a[href^="/c/"]')?.textContent)).toEqual([
    '공개캐릭터1',
    '공개캐릭터2'
  ])
  expect(guestRosterRows()[0]?.querySelector('[aria-label="완료"]')).not.toBeNull()
  expect(guestRosterRows()[1]?.querySelector('[aria-label="미완료"]')).not.toBeNull()
  expect(
    guestRosterRows()[0]
      ?.querySelector('[aria-label="세팅 경고"]')
      ?.getAttribute('aria-description')
  ).toBe('상의 마법부여 없음')
  const controls = [...container.querySelectorAll('main button, main a')].map((item) =>
    item.textContent?.trim()
  )
  expect(controls).toEqual(expect.arrayContaining(['갱신', '필터', '열 설정']))
  for (const action of ['수정', '모험단 연동']) {
    expect(controls).not.toContain(action)
  }
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([guestWeekly.adventureName])

  await act(async () =>
    mainSearchBox().querySelector<HTMLButtonElement>('button[aria-label="검색어 지우기"]')!.click()
  )
  const recent = await vi.waitFor(() => {
    const button = document.querySelector<HTMLButtonElement>('button[data-search-history-item]')
    expect(button?.textContent).toBe(guestWeekly.adventureName)

    return button!
  })
  await act(async () => recent.click())
  await vi.waitFor(() => expect(requestedPaths(guestWeeklyPath)).toHaveLength(2))
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))

  const href = window.location.pathname + window.location.search
  await act(async () => root.unmount())
  root = createRoot(container)
  await openAccountPath(href)
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(requestedPaths(guestWeeklyPath)).toHaveLength(3)
  expect(requestedPaths(guestRefreshPath)).toEqual([])
  expectNoAdventureRequests()
})

it('공개 모험단을 직접 갱신하면 인증 없이 상태를 확인하고 같은 ID의 주간 현황을 다시 조회한다', async () => {
  const fetchRequests = vi.spyOn(globalThis, 'fetch')
  onTestFinished(() => {
    fetchRequests.mockRestore()
  })
  const posts: unknown[] = []
  const updated = {
    ...guestWeekly,
    characters: [
      guestWeekly.characters[0]!,
      { ...guestWeekly.characters[1]!, characterName: '새이름' }
    ]
  }
  let checks = 0
  server.use(
    guestLookupHandler(),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () =>
      HttpResponse.json(checks >= 2 ? updated : guestWeekly)
    ),
    http.post(`${SITE_API_URL}${guestRefreshPath}`, async ({ request }) => {
      posts.push(await request.json())

      return HttpResponse.json({ accepted: true })
    }),
    http.get(`${SITE_API_URL}${guestRefreshPath}`, () => {
      checks++

      return HttpResponse.json({ pending: checks < 2 })
    })
  )
  await openAccountPath(`/adventures?adventureName=${guestWeekly.adventureName}`)
  await vi.waitFor(() => expect(guestRefreshButton()?.disabled).toBe(false))
  expect(requestedPaths(guestRefreshPath)).toEqual([])

  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const button = guestRefreshButton()!
    await act(async () => {
      button.click()
      button.click()
    })
    await vi.waitFor(() => expect(checks).toBe(1))
    expect(guestRefreshButton('받는 중')?.disabled).toBe(true)
    expect(guestRosterRows()[1]?.textContent).toContain('공개캐릭터2')
    expect(requestedPaths(guestWeeklyPath)).toHaveLength(1)

    await act(() => vi.advanceTimersByTimeAsync(3000))
    await vi.waitFor(() => expect(guestRosterRows()[1]?.textContent).toContain('새이름'))
    expect(container.querySelector('main [role="status"][aria-atomic]')?.textContent).toBe(
      '캐릭터 2명이 갱신됐어요.'
    )
    expect(guestRefreshButton()?.disabled).toBe(true)
    expect(requestedPaths(guestLookupPath)).toHaveLength(1)
    expect(requestedPaths(guestWeeklyPath)).toHaveLength(2)
    expect(posts).toEqual([{}])
    const refreshRequests = fetchRequests.mock.calls.flatMap(([request]) =>
      request instanceof Request && request.url === `${SITE_API_URL}${guestRefreshPath}`
        ? [[request.method, request.credentials, request.headers.get('X-DFragon-Account-Id')]]
        : []
    )
    expect(refreshRequests).toEqual([
      ['POST', 'omit', null],
      ['GET', 'omit', null],
      ['GET', 'omit', null]
    ])
    expectNoAdventureRequests()

    await act(() => vi.advanceTimersByTimeAsync(5 * 60_000))
    expect(guestRefreshButton()?.disabled).toBe(false)
    expect(container.querySelector('main [role="status"][aria-atomic]')?.textContent).toBe('')
  } finally {
    vi.useRealTimers()
  }
})

it.each(['이름 검색', '공개 링크'])(
  '%s으로 연 모험단이 갱신 중 개명해도 같은 ID의 새 이름을 표시한다',
  async (entry) => {
    let refreshed = false
    const renamed = { ...guestWeekly, adventureName: '새모험단' }
    server.use(
      guestLookupHandler(),
      http.get(`${SITE_API_URL}${guestWeeklyPath}`, () =>
        HttpResponse.json(refreshed ? renamed : guestWeekly)
      ),
      http.post(`${SITE_API_URL}${guestRefreshPath}`, () => {
        refreshed = true

        return HttpResponse.json({ accepted: true })
      }),
      http.get(`${SITE_API_URL}${guestRefreshPath}`, () => HttpResponse.json({ pending: false }))
    )
    const id = entry === '공개 링크' ? '&publicAdventureId=31' : ''
    await openAccountPath(`/adventures?adventureName=${guestWeekly.adventureName}${id}`)
    await vi.waitFor(() => expect(guestRefreshButton()?.disabled).toBe(false))
    await act(async () => guestRefreshButton()!.click())
    await vi.waitFor(() => {
      expect(container.querySelector('main h1')?.textContent).toBe(renamed.adventureName)
      expect(mainSearchBox().querySelector('input')?.value).toBe(renamed.adventureName)
      expect(new URLSearchParams(window.location.search).get('adventureName')).toBe(
        renamed.adventureName
      )
    })
    expect(requestedPaths(guestLookupPath)).toHaveLength(entry === '공개 링크' ? 0 : 1)
    expect(guestRosterRows()).toHaveLength(2)
    expect(requestedPaths(guestWeeklyPath)).toHaveLength(2)
    expect(container.querySelector('main [role="status"][aria-atomic]')?.textContent).toBe(
      '캐릭터 2명이 갱신됐어요.'
    )
    expectNoAdventureRequests()
  }
)

it('로그인한 공개 주간 표에서 갱신 요청과 상태 확인이 실패하면 각 요청을 다시 시도한다', async () => {
  let posts = 0
  let checks = 0
  server.use(
    adventureHandlers.member,
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () => HttpResponse.json(guestWeekly)),
    http.post(`${SITE_API_URL}${guestRefreshPath}`, () => {
      posts++

      if (posts === 1) {
        return HttpResponse.error()
      }

      return HttpResponse.json({ accepted: true })
    }),
    http.get(`${SITE_API_URL}${guestRefreshPath}`, () => {
      checks++

      if (checks === 1) {
        return HttpResponse.error()
      }

      return HttpResponse.json({ pending: false })
    })
  )
  await openAccountPath(
    `/adventures?publicAdventureId=${guestWeekly.adventureId}&adventureName=${guestWeekly.adventureName}`
  )
  await vi.waitFor(() => expect(guestRefreshButton()?.disabled).toBe(false))
  expect(mainSearchBox()).toBeNull()
  expect(requestedPaths(guestRefreshPath)).toEqual([])

  await act(async () => guestRefreshButton()!.click())
  await vi.waitFor(() => expect(guestRefreshButton('갱신 다시 시도')?.disabled).toBe(false))
  expect(checks).toBe(0)
  await act(async () => guestRefreshButton('갱신 다시 시도')!.click())
  await vi.waitFor(() => expect(guestRefreshButton('상태 다시 확인')?.disabled).toBe(false))
  await act(async () => guestRefreshButton('상태 다시 확인')!.click())
  await vi.waitFor(() => expect(guestRefreshButton()?.disabled).toBe(true))
  expect(posts).toBe(2)
  expect(checks).toBe(2)
  expect(requestedPaths(guestLookupPath)).toEqual([])
  expect(requestedPaths(guestWeeklyPath)).toHaveLength(2)
  expectNoAdventureRequests()
})

it('공개 갱신 상태를 확인하는 동안 다른 모험단을 검색하면 새 주간 표와 갱신 버튼을 사용한다', async () => {
  const next = { ...guestWeekly, adventureId: '32', adventureName: '모험단2' }
  const pending = Promise.withResolvers<void>()
  onTestFinished(() => pending.resolve())
  server.use(
    guestLookupHandler(),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () => HttpResponse.json(guestWeekly)),
    http.post(`${SITE_API_URL}${guestRefreshPath}`, () => HttpResponse.json({ accepted: true })),
    http.get(`${SITE_API_URL}${guestRefreshPath}`, async () => {
      await pending.promise

      return HttpResponse.json({ pending: false })
    }),
    http.get(`${SITE_API_URL}/public/adventures/by-name/${next.adventureName}`, () =>
      HttpResponse.json({
        adventureId: next.adventureId,
        adventureName: next.adventureName,
        hasVisibleCharacters: true
      })
    ),
    http.get(`${SITE_API_URL}/public/adventures/${next.adventureId}/weekly`, () =>
      HttpResponse.json(next)
    )
  )
  await openAccountPath(`/adventures?adventureName=${guestWeekly.adventureName}`)
  await vi.waitFor(() => expect(guestRefreshButton()?.disabled).toBe(false))
  await act(async () => guestRefreshButton()!.click())
  await vi.waitFor(() => expect(requestedPaths(guestRefreshPath)).toHaveLength(2))

  await searchName(next.adventureName)
  await vi.waitFor(() =>
    expect(container.querySelector('main h1')?.textContent).toBe(next.adventureName)
  )
  await act(async () => pending.resolve())
  expect(guestRefreshButton()?.disabled).toBe(false)
  expect(container.querySelector('main [role="status"][aria-atomic]')?.textContent).toBe('')
  expect(requestedPaths(guestWeeklyPath)).toHaveLength(1)
  expect(requestedPaths(`/public/adventures/${next.adventureId}/weekly`)).toHaveLength(1)
  expect(requestedPaths(`/public/adventures/${next.adventureId}/refresh`)).toEqual([])
})

it('비로그인 주간 표는 저장한 행 수를 복원하고 탭 복귀 시 공개 목록을 다시 확인해도 필터를 유지한다', async () => {
  localStorage.setItem(
    'dfragon:table-preferences',
    JSON.stringify({ version: 1, ownedRoster: { pageSize: 8, pinned: false } })
  )
  const recheck = Promise.withResolvers<void>()
  onTestFinished(() => recheck.resolve())
  let checking = false
  server.use(
    guestLookupHandler(),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, async () => {
      if (checking) {
        await recheck.promise
      }

      return HttpResponse.json(guestWeekly)
    })
  )
  await openAccountPath(`/adventures?adventureName=${guestWeekly.adventureName}`)
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(container.querySelector('main [aria-label="페이지당 행 수"]')?.textContent).toContain(
    '8개씩'
  )
  const reset = [...container.querySelectorAll<HTMLButtonElement>('main button')].find(
    (button) => button.textContent.trim() === '초기화'
  )
  await act(async () => reset!.click())
  expect(container.querySelector('main [aria-label="캐릭터 열 고정 해제"]')).not.toBeNull()
  await typeAccountInput('캐릭터 검색', '공개캐릭터2')
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(1))

  checking = true
  await returnToTab(true)
  await vi.waitFor(() =>
    expect(container.querySelector('main [aria-busy] [role="status"]')?.textContent).toBe(
      '모험단 조회 중'
    )
  )
  expect(guestRosterRows()).toHaveLength(0)
  expect(guestRefreshButton()?.disabled).toBe(true)
  recheck.resolve()
  await vi.waitFor(() => expect(guestRefreshButton()?.disabled).toBe(false))
  expect(guestRosterRows()).toHaveLength(1)
  expect(guestRosterRows()[0]?.textContent).toContain('공개캐릭터2')
})

it('게스트 주간 조회가 실패하면 같은 이름으로 다시 요청하고 다른 검색을 시작하면 직전 행을 숨긴다', async () => {
  let weeklyFailed = true
  const nextLookup = Promise.withResolvers<void>()
  onTestFinished(() => nextLookup.resolve())
  server.use(
    guestLookupHandler(),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () =>
      weeklyFailed ? HttpResponse.error() : HttpResponse.json(guestWeekly)
    ),
    http.get(`${SITE_API_URL}/public/adventures/by-name/모험단2`, async () => {
      await nextLookup.promise

      return HttpResponse.json({
        adventureId: '32',
        adventureName: '모험단2',
        hasVisibleCharacters: false
      })
    })
  )
  await openAccountPath(`/adventures?adventureName=${guestWeekly.adventureName}`)
  await vi.waitFor(() => expect(container.querySelector('main [role="alert"]')).not.toBeNull())
  expect(guestRosterRows()).toEqual([])

  weeklyFailed = false
  await searchName(guestWeekly.adventureName)
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))

  await searchName('모험단2')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="status"]')?.textContent).toBe('모험단 조회 중')
  )
  expect(guestRosterRows()).toEqual([])
  nextLookup.resolve()
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('공개 캐릭터가 없습니다.')
  )
  expect(requestedPaths('/public/adventures/32/weekly')).toEqual([])
  expectNoAdventureRequests()
})

it('주소에 검색할 수 없는 모험단 이름이 있으면 공개 조회를 요청하지 않는다', async () => {
  await openAccountPath('/adventures?adventureName=..')
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('검색할 수 없는 이름입니다.')
  )
  expect(requested.some(({ pathname }) => pathname.includes('/public/adventures/'))).toBe(false)
  expectNoAdventureRequests()
})

it('로그인하면 이름으로 접속한 주소에서도 연동한 모험단을 관리한다', async () => {
  serveAdventure()
  server.use(
    http.get(`${SITE_API_URL}/account/adventures/31/characters`, () =>
      HttpResponse.json({ adventureName: '합성 모험단', characters: [] })
    )
  )
  await openAccountPath(`/adventures?adventureName=${guestWeekly.adventureName}`)
  await vi.waitFor(() =>
    expect(container.querySelector('main h2')?.textContent).toBe('합성 모험단')
  )
  expect(container.querySelector('main')?.textContent).toContain('모험단 연동')
  expect(mainSearchBox()).toBeNull()
  expect(requested.some(({ pathname }) => pathname.includes('/public/adventures/'))).toBe(false)
})

it('검색창은 검색 대상, 이름 칸, 검색 버튼 순으로 두고 대상 기본값은 전체 서버다', async () => {
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))

  const box = mainSearchBox()
  expect(
    [...box.querySelectorAll('button, input[type="search"]')].map((control) =>
      control.getAttribute('aria-label')
    )
  ).toEqual(['검색 대상', '캐릭터 이름', '검색'])
  expect(box.querySelector('button[aria-label="검색 대상"]')?.textContent).toBe('전체 서버')
})

it('검색 대상에는 전체 서버, 각 서버와 모험단이 있고 서버를 고르면 캐릭터 이름을 입력한다', async () => {
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))
  await act(async () =>
    mainSearchBox().querySelector<HTMLButtonElement>('button[aria-label="검색 대상"]')!.click()
  )

  const elements = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  const options = elements.map((item) => item.textContent)
  expect(options[0]).toBe('전체 서버')
  expect(options.slice(1).toSorted()).toEqual(
    [...Object.values(CHARACTER_SERVER_NAMES), '모험단'].toSorted()
  )
  await act(async () => elements.find((item) => item.textContent === '카인')!.click())

  const input = mainSearchBox().querySelector<HTMLInputElement>('input[type="search"]')!
  expect(input.getAttribute('aria-label')).toBe('캐릭터 이름')
  expect(input.getAttribute('placeholder')).toBe('캐릭터 이름')
})

it.each([
  ['캐릭터', 'characterName'],
  ['모험단', 'adventureName']
])(
  '첫 화면에서 %s 검색으로 쿼리가 바뀌어도 판매 중인 계산기 링크를 다시 조회하지 않는다',
  async (scope, key) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-10T12:00:00+09:00'))
    onTestFinished(() => {
      vi.useRealTimers()
    })
    server.use(...publicAdventureHandlers)
    serveCharacterSearch([])
    window.history.replaceState(null, '', '/')
    await act(async () => root.render(<WebApp host={host} />))

    if (scope === '모험단') {
      await chooseScope(scope)
    }

    await searchName('없는이름')

    expect(window.location.pathname).toBe('/')
    expect(new URLSearchParams(window.location.search).get(key)).toBe('없는이름')
    expect(requestedPaths('/site-posts')).toHaveLength(1)
  }
)

it('모험단 검색은 이름 전체를 보내고 부분 일치에는 오류를 보여 준 뒤 정확히 일치하면 공개 주간 표를 연다', async () => {
  const adventureName = '합성 모험단 가나다라 ABC'
  const missingMessage = '존재하지 않는 모험단입니다. 모험단명을 확인해 주세요.'
  const searched: string[] = []
  server.use(
    http.get(`${SITE_API_URL}/public/adventures/by-name/:adventureName`, ({ params }) => {
      searched.push(String(params.adventureName))
      if (params.adventureName === adventureName) {
        return HttpResponse.json({
          adventureId: '31',
          adventureName,
          hasVisibleCharacters: true
        })
      }

      return HttpResponse.json(
        { error: { code: 'ADVENTURE_NOT_FOUND', message: missingMessage } },
        { status: 404 }
      )
    }),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () =>
      HttpResponse.json({ ...guestWeekly, adventureName })
    )
  )
  await openAccountPath('/')
  await chooseScope('모험단')
  const input = mainSearchBox().querySelector<HTMLInputElement>('input[type="search"]')!
  expect(input.getAttribute('aria-label')).toBe('모험단 이름')
  expect(input.placeholder).toBe('모험단 이름')
  expect(input.maxLength).toBe(40)

  await searchName('합성 모험단')
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(missingMessage)
  )
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])
  expect(window.location.pathname).toBe('/')
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
    adventureName: '합성 모험단'
  })
  expect(requestedPaths(guestWeeklyPath)).toEqual([])

  await searchName(` ${adventureName} `)
  await waitForPath('/adventures')
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(container.querySelector('main h1')?.textContent).toBe(adventureName)
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([adventureName])
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toMatchObject({
    publicAdventureId: '"31"',
    adventureName
  })
  expect(searched).toEqual(['합성 모험단', adventureName])
  expect(requestedPaths(guestWeeklyPath)).toHaveLength(1)
  expect(searchRequests()).toEqual([])
  expect(requestedPaths('/account/adventures')).toEqual([])
})

it.each(['비로그인', '소유자', '다른 계정'])(
  '공개 캐릭터가 없는 모험단을 검색하면 %s의 소유권에 맞는 화면이 열린다',
  async (viewer) => {
    if (viewer === '소유자') {
      serveAdventure()
      server.use(
        http.get(`${SITE_API_URL}/account/adventures/31/characters`, () =>
          HttpResponse.json({ adventureName: '합성 모험단', characters: [] })
        )
      )
    } else if (viewer === '다른 계정') {
      server.use(
        http.get(`${SITE_API_URL}/auth/session`, () =>
          HttpResponse.json({ account: FIRST_ACCOUNT })
        ),
        http.get(`${SITE_API_URL}/account/adventures`, () => HttpResponse.json({ adventures: [] }))
      )
    }
    server.use(
      http.get(`${SITE_API_URL}/public/adventures/by-name/:adventureName`, () =>
        HttpResponse.json({
          adventureId: '31',
          adventureName: '합성 모험단',
          hasVisibleCharacters: false
        })
      )
    )

    const search = new URLSearchParams({ adventureName: '합성 모험단' })
    await openAccountPath(`/?${search}`)

    if (viewer === '소유자') {
      await waitForPath('/adventures')
      expect(new URLSearchParams(window.location.search).get('adventureId')).toBe('"31"')
      await vi.waitFor(() =>
        expect(requestedPaths('/account/adventures/31/characters')).toHaveLength(1)
      )
    } else {
      await vi.waitFor(() =>
        expect(container.querySelector('main section p')?.textContent).toBe(
          '공개 캐릭터가 없습니다.'
        )
      )
      expect(window.location.pathname).toBe('/')
      expect(container.querySelector('main a[href^="/adventures"]')).toBeNull()
    }
    expect(requestedPaths('/public/adventures/31/characters')).toEqual([])
    expect(requestedPaths(guestWeeklyPath)).toEqual([])
    expect(searchRequests()).toEqual([])
  }
)

it('같은 모험단을 다시 검색하면 공개 상태를 다시 확인한 뒤 새로 확인한 ID의 주간 표를 연다', async () => {
  const adventureName = '합성 모험단'
  let reads = 0
  const pendingResponse = Promise.withResolvers<void>()
  onTestFinished(() => pendingResponse.resolve())
  server.use(
    http.get(`${SITE_API_URL}/public/adventures/by-name/:adventureName`, async () => {
      reads++
      if (reads === 1) {
        return HttpResponse.json({ adventureId: '31', adventureName, hasVisibleCharacters: false })
      }

      await pendingResponse.promise

      return HttpResponse.json({ adventureId: '32', adventureName, hasVisibleCharacters: true })
    }),
    http.get(`${SITE_API_URL}/public/adventures/32/weekly`, () =>
      HttpResponse.json({ ...guestWeekly, adventureId: '32', adventureName })
    )
  )
  const search = new URLSearchParams({ adventureName })
  await openAccountPath(`/?${search}`)
  await vi.waitFor(() =>
    expect(container.querySelector('main section p')?.textContent).toBe('공개 캐릭터가 없습니다.')
  )

  await searchName(adventureName)

  await vi.waitFor(() => expect(reads).toBe(2))
  await vi.waitFor(() =>
    expect(container.querySelector('main section [role="status"]')?.textContent).toBe(
      '모험단을 찾는 중입니다.'
    )
  )
  expect(window.location.pathname).toBe('/')
  expect(container.querySelector('main section p')).toBeNull()

  pendingResponse.resolve()
  await waitForPath('/adventures')
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(container.querySelector('main h1')?.textContent).toBe(adventureName)
  expect(new URLSearchParams(window.location.search).get('publicAdventureId')).toBe('"32"')
  expect(requestedPaths('/public/adventures/32/weekly')).toHaveLength(1)
  expect(requestedPaths(guestWeeklyPath)).toEqual([])
})

it('통합 검색에서 공개 주간 표를 열고 다시 조회한 뒤 캐릭터 상세에서 돌아오면 같은 주간 표를 표시한다', async () => {
  server.use(
    guestLookupHandler(),
    http.get(`${SITE_API_URL}${guestWeeklyPath}`, () => HttpResponse.json(guestWeekly)),
    http.get(`${SITE_API_URL}/characters/:serverId/:characterId`, failure)
  )
  await openAccountPath('/')
  const initialHistoryLength = window.history.length
  await chooseScope('모험단')
  await searchName(guestWeekly.adventureName)
  await waitForPath('/adventures')
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(window.history.length).toBe(initialHistoryLength + 1)
  const weeklyLocation = window.location.search
  expect(mainSearchBox().querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe(
    guestWeekly.adventureName
  )

  await act(async () => mainSearchBox().requestSubmit())
  await vi.waitFor(() => expect(requestedPaths(guestWeeklyPath)).toHaveLength(2))
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  const firstCharacterLink =
    guestRosterRows()[0]?.querySelector<HTMLAnchorElement>('a[href^="/c/"]')
  await act(async () => firstCharacterLink!.click())
  await waitForPath('/c/cain/public-first')
  await act(async () => window.history.back())
  await waitForPath('/adventures')
  await vi.waitFor(() => expect(guestRosterRows()).toHaveLength(2))
  expect(window.location.search).toBe(weeklyLocation)
  expect(requestedPaths(guestLookupPath)).toHaveLength(1)
  expectNoAdventureRequests()
})

it('캐릭터 검색을 제출하면 결과가 한 명이어도 첫 화면에 목록을 보이고, 고른 캐릭터의 상세로 가며 뒤로 가면 목록으로 돌아온다', async () => {
  serveCharacterSearch([candidateRow('한명', 'cain', 'only-1', 50000)])
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))

  await searchName(' 한명 ')

  await waitForPath('/')
  expect(mainSearchBox().closest('main > .site-panels')).not.toBeNull()
  expect(container.querySelector('main .site-panel-fill')).toBeNull()
  expect(container.querySelector('main img[src="/icons/dfragon-logo.svg"]')).toBeNull()
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
    characterName: '한명',
    serverId: 'all'
  })
  await vi.waitFor(() =>
    expect(searchResultCards()).toEqual([
      ['/c/cain/only-1', '한명카인크루세이더(남)명성50,000점수-']
    ])
  )
  expect(searchRequests().map((url) => Object.fromEntries(url.searchParams))).toEqual([
    { characterName: '한명', serverId: 'all', limit: '20' }
  ])

  await act(async () => container.querySelector<HTMLAnchorElement>('main section li > a')!.click())

  await waitForPath('/c/cain/only-1')
  await act(async () => window.history.back())
  await waitForPath('/')
  await vi.waitFor(() => expect(searchResultCards()).toHaveLength(1))
})

it('서버를 고른 캐릭터 검색은 그 서버로 찾고 응답 순서대로 카드를 보인다', async () => {
  serveCharacterSearch([
    candidateRow('카인검색1', 'cain', 'server-1', 90000, { calculator: 'buff', value: 4_120_000 }),
    candidateRow('카인검색', 'cain', 'server-2', null)
  ])
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))
  await chooseScope('카인')

  await searchName('카인검색')

  await waitForPath('/')
  await vi.waitFor(() =>
    expect(searchResultCards()).toEqual([
      ['/c/cain/server-1', '카인검색1카인크루세이더(남)명성90,000버프 점수4,120,000'],
      ['/c/cain/server-2', '카인검색카인크루세이더(남)명성-점수-']
    ])
  )
  expect(container.querySelector('main h1')?.textContent).toBe('검색')
  expect(searchRequests().map((url) => url.searchParams.get('serverId'))).toEqual(['cain'])
})

it('캐릭터 이름 한 글자를 제출하면 첫 화면에서 그 이름으로 찾는다', async () => {
  serveCharacterSearch([candidateRow('가', 'cain', 'single-1', 1000)])
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))

  await searchName('가')

  await waitForPath('/')
  await vi.waitFor(() =>
    expect(searchResultCards()).toEqual([
      ['/c/cain/single-1', '가카인크루세이더(남)명성1,000점수-']
    ])
  )
  expect(searchRequests().map((url) => url.searchParams.get('characterName'))).toEqual(['가'])
})

it('검색 결과가 없으면 검색한 이름의 목록 상자에 찾지 못했다는 문구를 보인다', async () => {
  serveCharacterSearch([])
  window.history.replaceState(null, '', '/?characterName=없는이름&serverId=all')
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() =>
    expect(container.querySelector('main section p')?.textContent).toBe('캐릭터를 찾지 못했습니다.')
  )
  expect(container.querySelector('main section h2')?.textContent).toBe('없는이름')
  expect(container.querySelector('main table')).toBeNull()
})

it('주소의 이름이 열세 글자면 검색 화면은 요청하지 않는다', async () => {
  serveCharacterSearch([])
  window.history.replaceState(
    null,
    '',
    '/?characterName=가나다라마바사아자차카타파&serverId=unknown'
  )
  await act(async () => root.render(<WebApp host={host} />))

  expect(container.querySelector('main section h2')?.textContent).toBe('가나다라마바사아자차카타파')
  expect(container.querySelector('main section p')?.textContent).toBe('검색할 수 없는 이름입니다.')
  expect(container.querySelector('main header')?.textContent).toBe('검색서버전체 서버')
  expect(searchRequests()).toEqual([])
})

it.each(['/', '/?utm_source=share'])(
  '이름 검색 진입 주소 %s는 검색이나 가격을 조회하지 않고 입력 화면을 연다',
  async (path) => {
    window.history.replaceState(null, '', path)
    await act(async () => root.render(<WebApp host={host} />))

    await vi.waitFor(() =>
      expect(document.title).toBe('던파 캐릭터 검색, 장비 시뮬레이터 - DFragon 디프래곤')
    )
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://dfragon.com/'
    )
    expect(document.querySelector('meta[name="robots"]')).toBeNull()
    expect(currentMenu()).toBe('통합 검색')
    expect(siteMenu().querySelector('a[href="/find"]')?.textContent).toBe('조건 검색')
    expect(siteMenu().querySelector('a[href="/notices"], a[href="/blog"]')).toBeNull()
    expect(mainSearchBox().querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('')
    expect(mainSearchBox().contains(document.activeElement)).toBe(false)
    const panel = mainSearchBox().closest('main > .site-panel.site-panel-fill')
    expect(panel).not.toBeNull()
    expect(panel?.querySelector('img[alt="DFragon"]')?.getAttribute('src')).toBe(
      '/icons/dfragon-logo.svg'
    )
    expect(container.querySelector('main .site-panels')).toBeNull()
    expect(panel?.textContent).not.toContain('캐릭터 또는 모험단 검색')
    expect(panel?.querySelector('.state, :scope > .border-t')).toBeNull()
    expect(container.querySelector('main h1, main section h2')).toBeNull()
    expect(searchRequests()).toEqual([])
    expect(requestedPaths('/items/soul-prices')).toEqual([])
  }
)

it('이름 검색 결과에서 다시 검색하고 뒤로 가면 이름과 서버를 복원하며, 메뉴로는 빈 검색창을 연다', async () => {
  const candidates = [
    candidateRow('큰검색', 'cain', 'home-1', 1000),
    candidateRow('다시검색', 'prey', 'home-2', 2000)
  ]
  server.use(
    http.get(`${SITE_API_URL}/characters`, ({ request }) => {
      const { searchParams } = new URL(request.url)
      const rows = candidates.filter(
        ({ characterName, serverId }) =>
          searchParams.get('characterName') === characterName &&
          searchParams.get('serverId') === serverId
      )

      return HttpResponse.json({ rows })
    })
  )
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))
  await chooseScope('카인')
  await searchName(' 큰검색 ')

  const cainCards = [['/c/cain/home-1', '큰검색카인크루세이더(남)명성1,000점수-']]
  await vi.waitFor(() => expect(searchResultCards()).toEqual(cainCards))
  const panel = mainSearchBox().closest('.site-panel')
  expect(panel?.querySelector('.state')).toBeNull()
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
    characterName: '큰검색',
    serverId: 'cain'
  })
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
  expect(document.querySelector('link[rel="canonical"]')).toBeNull()

  await chooseScope('프레이')
  await searchName('다시검색')
  await vi.waitFor(() =>
    expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
      characterName: '다시검색',
      serverId: 'prey'
    })
  )
  const searchInput = () => mainSearchBox().querySelector<HTMLInputElement>('input[type="search"]')!
  const searchScope = () => mainSearchBox().querySelector('button[aria-label="검색 대상"]')!
  expect(searchInput().value).toBe('다시검색')
  expect(searchScope().textContent).toBe('프레이')
  await vi.waitFor(() =>
    expect(searchResultCards()).toEqual([
      ['/c/prey/home-2', '다시검색프레이크루세이더(남)명성2,000점수-']
    ])
  )

  await act(async () => window.history.back())
  await vi.waitFor(() => expect(searchInput().value).toBe('큰검색'))
  expect(searchScope().textContent).toBe('카인')
  expect(currentMenu()).toBe('통합 검색')
  expect(searchResultCards()).toEqual(cainCards)

  const nameSearchLink = siteMenu().querySelector<HTMLAnchorElement>('a[aria-current="page"]')!
  await act(async () => nameSearchLink.click())
  await vi.waitFor(() => expect(window.location.search).toBe(''))
  expect(window.location.pathname).toBe('/')
  expect(searchInput().value).toBe('')
  expect(searchScope().textContent).toBe('전체 서버')
  expect(container.querySelector('main section h2')).toBeNull()
  expect(requestedPaths('/items/soul-prices')).toEqual([])
  expect(searchRequests().map((url) => url.searchParams.get('characterName'))).toEqual([
    '큰검색',
    '다시검색'
  ])
})

it.each(['/?characterName=', '/?serverId=prey'])(
  '검색 인자가 잘못된 %s는 입력창과 기존 오류 문구를 보이고 검색하지 않는다',
  async (path) => {
    window.history.replaceState(null, '', path)
    await act(async () => root.render(<WebApp host={host} />))

    expect(mainSearchBox()).not.toBeNull()
    expect(container.querySelector('main section p')?.textContent).toBe(
      '검색할 수 없는 이름입니다.'
    )
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
    expect(searchRequests()).toEqual([])
  }
)

it('첫 화면 메뉴에서 계산기를 두 번 열어도 시세 캐시를 유지한다', async () => {
  server.use(amplifyHandlers.prices)
  window.history.replaceState(null, '', '/')
  await act(async () => root.render(<WebApp host={host} />))
  expect(requestedPaths('/items/amplify-prices')).toEqual([])
  expect(container.querySelector('main a[href="/amplify"]')).toBeNull()
  await clickText('aside nav a[href="/amplify"]', '강화, 증폭 기댓값 계산기')
  await waitForPath('/amplify')
  await vi.waitFor(() => expect(container.querySelector('main input[type="range"]')).not.toBeNull())
  expect(document.title).toBe('던파 강화, 증폭 기댓값 계산기 - DFragon 디프래곤')
  expect(currentMenu()).toBe('강화, 증폭 기댓값 계산기')
  expect(requestedPaths('/items/amplify-prices')).toHaveLength(1)
  await openHome()
  await clickText('aside nav a[href="/amplify"]', '강화, 증폭 기댓값 계산기')
  await waitForPath('/amplify')
  await vi.waitFor(() =>
    expect(container.querySelector('main input[aria-label="운 분포"]')).not.toBeNull()
  )
  expect(container.querySelector('main h1.sr-only')?.textContent).toBe(
    '던파 강화, 증폭 기댓값 계산기'
  )
  expect(container.querySelector('main h1:not(.sr-only)')).toBeNull()
  expect(requestedPaths('/items/amplify-prices')).toHaveLength(1)
})

it('계산기 기본 주소로 이동한 뒤 뒤로, 앞으로 가면 같은 경로의 탭과 장비를 복원한다', async () => {
  server.use(amplifyHandlers.prices)
  window.history.replaceState(null, '', '/amplify')
  const router = getRouter()
  await act(async () => root.render(<WebApp host={host} router={router} />))
  await clickText('main [role="tab"]', '강화')
  await clickText('main button', '방어구')
  await vi.waitFor(() => expect(window.location.search).toContain('kind=reinforce'))
  await act(async () => router.navigate({ to: '/amplify' }))
  await vi.waitFor(() => expect(window.location.search).toBe(''))
  expect(container.querySelector('main [aria-selected="true"]')?.textContent).toBe('증폭')
  expect(container.querySelector('main')?.textContent).toContain('방어구 +0 → +11')
  await act(async () => window.history.back())
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('방어구 +10 → +12')
  )
  await act(async () => window.history.forward())
  await vi.waitFor(() =>
    expect(container.querySelector('main')?.textContent).toContain('방어구 +0 → +11')
  )
})

it('연속 단가 입력은 즉시 계산하고 마지막 값으로 주소를 갱신하며 판매 중인 계산기 링크는 다시 조회하지 않는다', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-01-10T12:00:00+09:00'))
  onTestFinished(() => {
    vi.useRealTimers()
  })
  server.use(amplifyHandlers.prices)
  window.history.replaceState(null, '', '/amplify?slot=other:0:1')
  await act(async () => root.render(<WebApp host={host} />))
  const input = await vi.waitFor(() => {
    const field = container.querySelector<HTMLInputElement>(
      'main input[aria-label="모순의 결정체 단가"]'
    )
    expect(field).not.toBeNull()

    return field!
  })
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  for (const value of ['1', '12', '123', '1234', '12345']) {
    await act(async () => {
      setValue.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  expect(container.querySelector('main')?.textContent).toContain('27만 1,065 골드')
  await vi.waitFor(() => expect(window.location.search).toContain('12345'))
  expect(requestedPaths('/site-posts')).toHaveLength(1)
  expect(requestedPaths('/items/amplify-prices')).toHaveLength(1)
})

it('소울 결정 가격은 전용 주소에서만 보이고 첫 화면을 다녀와도 가격 캐시를 유지한다', async () => {
  window.history.replaceState(null, '', '/soul-prices')
  await act(async () => root.render(<WebApp host={host} />))

  const priceRows = () =>
    [
      ...container.querySelectorAll<HTMLTableRowElement>(
        'main section[aria-label="소울 결정 가격"] tbody tr'
      )
    ].map((row) => [...row.cells].map((cell) => cell.textContent))

  await vi.waitFor(() =>
    expect(priceRows()[0]).toEqual(['레어 소울 결정', '1,250', '625', '30,625'])
  )
  expect(container.querySelector('main h1')?.textContent).toBe('소울 결정 가격')
  expect(document.title).toBe('소울 결정 가격 - DFragon 디프래곤')
  expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
    'https://dfragon.com/soul-prices'
  )
  expect(currentMenu()).toBe('소울 결정 가격')
  expect(mainSearchBox()).toBeNull()
  const rows = priceRows()
  expect(requestedPaths('/items/soul-prices')).toHaveLength(1)

  await openHome()
  expect(mainSearchBox()).not.toBeNull()
  expect(priceRows()).toEqual([])
  expect(requestedPaths('/items/soul-prices')).toHaveLength(1)

  await openMoreMenu()
  const menuLink = siteMenu().querySelector<HTMLAnchorElement>('a[href="/soul-prices"]')!
  await act(async () => menuLink.click())
  await waitForPath('/soul-prices')
  expect(priceRows()).toEqual(rows)
  expect(requestedPaths('/items/soul-prices')).toHaveLength(1)
})

it('시뮬레이터 첫 화면은 통합 검색처럼 로고를 표시하고 캐릭터만 검색한다', async () => {
  window.history.replaceState(null, '', '/simulator')
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() => expect(document.title).toBe('장비 시뮬레이터 - DFragon 디프래곤'))
  expect(document.querySelector('meta[name="robots"]')).toBeNull()
  expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
    'https://dfragon.com/simulator'
  )
  expect(container.querySelector('header form[role="search"]')).toBeNull()
  expect(currentMenu()).toBe('장비 시뮬레이터')
  const main = container.querySelector('main')!
  expect(main.querySelectorAll('form[role="search"]')).toHaveLength(1)
  expect(main.querySelectorAll('h1, h2, h3, table')).toHaveLength(0)
  const panel = mainSearchBox().closest('main > .site-panel.site-panel-fill')
  expect(panel?.classList.contains('site-empty-search')).toBe(true)
  expect(panel?.querySelector('img[alt="DFragon"]')?.getAttribute('src')).toBe(
    '/icons/dfragon-logo.svg'
  )
  expect(mainSearchBox().querySelector('[aria-label="검색 대상"]')?.textContent).toBe('전체')
  expect(panel?.textContent).not.toContain('시뮬레이션할 캐릭터 검색')
  expect(panel?.querySelector('.state, :scope > .border-t')).toBeNull()
  await act(async () =>
    mainSearchBox().querySelector<HTMLButtonElement>('button[aria-label="검색 대상"]')!.click()
  )
  const options = [...document.querySelectorAll('[role="option"]')].map((item) => item.textContent)
  expect(options.toSorted()).toEqual(['전체', ...Object.values(CHARACTER_SERVER_NAMES)].toSorted())
  expect(searchRequests()).toEqual([])
})

it('시뮬레이터에서 서버와 이름으로 한 명을 찾으면 바로 그 캐릭터의 시뮬레이터를 연다', async () => {
  serveCharacterSearch([candidateRow('시뮬', 'cain', 'simulator-1', 1000)])
  window.history.replaceState(null, '', '/simulator')
  await act(async () => root.render(<WebApp host={host} />))

  await chooseScope('카인')
  await searchName(' 시뮬 ', mainSearchBox())

  await waitForPath('/c/cain/simulator-1/simulator')
  expect(searchRequests()[0]?.searchParams.get('serverId')).toBe('cain')
  expect(searchRequests()[0]?.searchParams.get('characterName')).toBe('시뮬')
})

it('시뮬레이터에서 후보가 여러 명이면 검색 조건을 유지하고 각 캐릭터의 시뮬레이터로 연결한다', async () => {
  serveCharacterSearch([
    candidateRow('시뮬가', 'cain', 'simulator-1', 1000),
    candidateRow('시뮬나', 'cain', 'simulator-2', 2000)
  ])
  window.history.replaceState(null, '', '/simulator')
  await act(async () => root.render(<WebApp host={host} />))

  await chooseScope('카인')
  const input = mainSearchBox().querySelector<HTMLInputElement>('input[type="search"]')!
  await act(async () => input.focus())
  await searchName(' 시뮬 ', mainSearchBox())

  await waitForPath('/simulator')
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
    characterName: '시뮬',
    serverId: 'cain'
  })
  await vi.waitFor(() =>
    expect(searchResultCards()).toEqual([
      ['/c/cain/simulator-1/simulator', '시뮬가카인크루세이더(남)명성1,000점수-'],
      ['/c/cain/simulator-2/simulator', '시뮬나카인크루세이더(남)명성2,000점수-']
    ])
  )
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
  expect(document.querySelector('link[rel="canonical"]')).toBeNull()
  const box = mainSearchBox()
  const panel = box.closest('.site-panel')
  expect(panel?.querySelector('.state')).toBeNull()
  expect(container.querySelector('main .site-panel-fill')).toBeNull()
  expect(box.contains(document.activeElement)).toBe(false)
  expect(box.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('시뮬')
  expect(box.querySelector('button[aria-label="검색 대상"]')?.textContent).toBe('카인')
  const list = container.querySelector('main section[aria-label="시뮬"]')!
  expect(box.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
  expect(container.querySelector('header form[role="search"]')).toBeNull()
})

it('시뮬레이터 검색 결과가 없으면 검색 화면과 같은 문구를 보인다', async () => {
  serveCharacterSearch([])
  window.history.replaceState(null, '', '/simulator?characterName=없는이름&serverId=all')
  await act(async () => root.render(<WebApp host={host} />))

  await vi.waitFor(() =>
    expect(container.querySelector('main section p')?.textContent).toBe('캐릭터를 찾지 못했습니다.')
  )
  expect(container.querySelector('main section h2')?.textContent).toBe('없는이름')
})

function summaryFavorite(): HTMLButtonElement | null {
  return container.querySelector(
    'section[aria-label="캐릭터 요약"] button:is([aria-label="즐겨찾기에 더하기"], [aria-label="즐겨찾기 해제"])'
  )
}

function favoriteRows(): (string | null)[] {
  return [...container.querySelectorAll('section[aria-label="즐겨찾기한 캐릭터"] tbody tr')].map(
    (row) => row.querySelector('a')?.getAttribute('href') ?? null
  )
}

it('상세의 별로 켠 즐겨찾기는 다시 열어도 켜져 있고, 즐겨찾기 화면에서 해제하면 목록에서 빠지고 상세의 별도 꺼진다', async () => {
  serveDetail()
  window.history.replaceState(null, '', DETAIL_PATH)
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() =>
    expect(summaryFavorite()?.getAttribute('aria-label')).toBe('즐겨찾기에 더하기')
  )

  expect(summaryFavorite()?.getAttribute('aria-pressed')).toBe('false')
  expectIcon(summaryFavorite(), <StarIcon />)
  await act(async () => summaryFavorite()!.click())

  expect(summaryFavorite()?.getAttribute('aria-pressed')).toBe('true')
  expectIcon(summaryFavorite(), <StarIcon filled />)

  expect(summaryFavorite()?.getAttribute('aria-label')).toBe('즐겨찾기 해제')
  await act(async () => root.unmount())
  const savedText = localStorage.getItem('dfragon:favorite-characters') ?? ''
  useFavoriteCharacterStore.setState({ favoriteCharacters: [] })
  localStorage.setItem('dfragon:favorite-characters', savedText)
  await act(async () => useFavoriteCharacterStore.persist.rehydrate())
  root = createRoot(container)
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() =>
    expect(summaryFavorite()?.getAttribute('aria-label')).toBe('즐겨찾기 해제')
  )

  await act(async () => root.unmount())
  window.history.pushState(null, '', '/favorites')
  root = createRoot(container)
  await act(async () => root.render(<WebApp host={host} />))

  await waitForPath('/favorites')
  expect(container.querySelector('main h1')).toBeNull()
  expect(favoriteRows()).toEqual([DETAIL_PATH])
  const unfavorite = container.querySelector<HTMLButtonElement>(
    'section[aria-label="즐겨찾기한 캐릭터"] button[aria-label="즐겨찾기 해제"]'
  )!
  await act(async () => unfavorite.click())

  expect(favoriteRows()).toEqual([])
  expect(container.querySelector('section[aria-label="즐겨찾기한 캐릭터"]')?.textContent).toBe(
    '즐겨찾기한 캐릭터즐겨찾기한 캐릭터가 없습니다.'
  )
  await act(async () => window.history.back())
  await waitForPath(DETAIL_PATH)
  await vi.waitFor(() =>
    expect(summaryFavorite()?.getAttribute('aria-label')).toBe('즐겨찾기에 더하기')
  )
})

function recentPopup(): HTMLElement | null {
  return document.querySelector('[aria-label="최근 본 캐릭터와 즐겨찾기"]')
}

it('상세에서 캐릭터 검색으로 돌아오면 최근 본 캐릭터를 검색창에서 열고 지울 수 있다', async () => {
  serveDetail()
  window.history.replaceState(null, '', DETAIL_PATH)
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() => expect(summaryFavorite()).not.toBeNull())
  const searchLink = siteMenu().querySelector<HTMLAnchorElement>('a[href="/"]')!
  await act(async () => searchLink.click())
  await waitForPath('/')
  const input = mainSearchBox().querySelector<HTMLInputElement>('input[aria-label="캐릭터 이름"]')!
  expect(recentPopup()).toBeNull()

  await act(async () => input.focus())

  await vi.waitFor(() => expect(recentPopup()).not.toBeNull())
  const items = [...recentPopup()!.querySelectorAll<HTMLAnchorElement>('li a')]
  expect(items.map((item) => [item.getAttribute('href'), item.textContent])).toEqual([
    [DETAIL_PATH, '하늘프레이126,965']
  ])
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '하')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await vi.waitFor(() => expect(recentPopup()).toBeNull())
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await vi.waitFor(() => expect(recentPopup()).not.toBeNull())

  const remove = recentPopup()!.querySelector<HTMLButtonElement>(
    'button[aria-label="하늘 최근 목록에서 지우기"]'
  )!
  await act(async () => remove.click())

  await vi.waitFor(() => expect(recentPopup()?.textContent).toContain('최근 본 캐릭터가 없습니다.'))
  expect(document.activeElement).toBe(input)
  expect(JSON.parse(localStorage.getItem('dfragon:recent-characters') ?? '{}')).toMatchObject({
    state: { recentCharacters: [] }
  })
})

it('예전 내 모험단 주소는 저장한 이름을 사용하지 않고 시즌을 유지해 로그인을 안내한다', async () => {
  localStorage.setItem(
    'dfragon:my-adventure',
    JSON.stringify({ state: { adventureName: '합성 모험단' }, version: 0 })
  )
  await openAccountPath('/my?season=10')

  await expectAdventureLogin('/adventures?season=10')
  expect(window.location.search).toBe('?season=10')
  expectNoAdventureRequests()
})

const SET_STATS = {
  computedAt: '2026-11-18T11:00:27.845Z',
  sampleSize: 4,
  equipmentSets: [
    { setId: '4ee7bd5912cda6e2a24c1f36d5202b46', name: '소울 페어리 세트', count: 3 },
    { setId: null, name: null, count: 1 }
  ],
  oathSets: [
    {
      setId: 16204,
      name: '야망의 용투 서약',
      count: 4,
      options: [{ name: '용투 : 세계를 태우는 불꽃', count: 4 }]
    }
  ],
  combos: [
    { equipmentSetId: '4ee7bd5912cda6e2a24c1f36d5202b46', oathSetId: 16204, count: 3 },
    { equipmentSetId: null, oathSetId: 16204, count: 1 }
  ]
}

// 합성 스킬 통계다. 스킬 탭이 받을 응답 모양만 맞춘다.
const SKILL_STATS = {
  computedAt: '2026-11-18T15:38:47.900Z',
  minFame: null,
  sampleSize: 0,
  skills: [],
  evolutions: [],
  enhancements: [],
  chainSampleSize: 0,
  chains: []
}

const ITEM_STATS = {
  computedAt: '2026-11-18T15:38:47.900Z',
  sampleSize: 4,
  oathUpgrades: [],
  slots: [
    {
      slotId: 'WEAPON',
      items: [
        {
          itemId: 'weapon-1',
          name: '합성 무기',
          typeDetail: null,
          rarity: '태초',
          level: 115,
          count: 4
        }
      ]
    },
    {
      slotId: 'RING',
      items: [
        {
          itemId: 'ring-1',
          name: '광휘를 머금은 눈동자',
          typeDetail: null,
          rarity: null,
          level: null,
          count: 3
        }
      ]
    }
  ]
}

function serveSetStats(): void {
  server.use(
    http.get(`${SITE_API_URL}/stats/sets`, () => HttpResponse.json(SET_STATS)),
    http.get(`${SITE_API_URL}/stats/items`, () => HttpResponse.json(ITEM_STATS)),
    http.get(`${SITE_API_URL}/rankings/fame`, () => HttpResponse.json({ characters: [] }))
  )
}

function rankingRequests(): URL[] {
  return requestedPaths('/rankings/fame')
}

function serveJobStats(): void {
  serveSetStats()
  server.use(
    http.get(`${SITE_API_URL}/stats/skills`, () => HttpResponse.json(SKILL_STATS)),
    http.get('*/closed/:jobId/:file', ({ params }) => {
      const file = String(params.file)
      if (file.endsWith('.skills.v1.json')) {
        return HttpResponse.json(SKILL_STATS)
      }

      if (file.endsWith('.sets-top.v1.json')) {
        return HttpResponse.json(SET_STATS)
      }

      if (file.endsWith('.items-top.v1.json')) {
        return HttpResponse.json({ ...ITEM_STATS, sampleSize: SET_STATS.sampleSize + 2 })
      }

      return failure()
    }),
    ...skillWindowHandlers([])
  )
}

function archiveRequests(): string[] {
  return requested.map(({ pathname }) => pathname).filter((path) => path.startsWith('/closed/'))
}

it.each(['/stats/sets', '/stats/weapons', '/stats/combos', '/stats/skills'])(
  '옛 주소 %s를 직업, 전직과 함께 열면 같은 query의 직업 통계로 옮긴다',
  async (path) => {
    serveJobStats()
    const [job] = RANKING_JOBS
    const [, grow] = job!.grows
    const search = `?jobId=${job!.jobId}&jobGrowId=${grow!.jobGrowId}`
    window.history.replaceState(null, '', `${path}${search}`)
    await act(async () => root.render(<WebApp host={host} />))

    await waitForPath('/stats/jobs')
    expect(window.location.search).toBe(search)
    await vi.waitFor(() =>
      expect(archiveRequests()).toContain(
        `/closed/${job!.jobId}/${grow!.jobGrowId}.all.skills.v1.json`
      )
    )
  }
)

it('직업 통계 주소를 직접 열면 아카이브에서 주소의 전직 통계와 세트 표본의 캐릭터 수를 보여 준다', async () => {
  serveJobStats()
  const [job] = RANKING_JOBS
  const [grow] = job!.grows
  const jobSearch = `?jobId=${job!.jobId}&jobGrowId=${grow!.jobGrowId}`
  window.history.replaceState(null, '', `/stats/jobs${jobSearch}`)
  await act(async () => root.render(<WebApp host={host} />))

  const prefix = `/closed/${job!.jobId}/${grow!.jobGrowId}.all`
  await vi.waitFor(() =>
    expect(archiveRequests().toSorted()).toEqual([
      `${prefix}.items-top.v1.json`,
      `${prefix}.sets-top.v1.json`,
      `${prefix}.skills.v1.json`
    ])
  )
  expect(currentMenu()).toBe('아카이브')
  expect(requestedPaths('/stats/skills')).toHaveLength(0)
  expect(requestedPaths('/stats/settings')).toHaveLength(0)
  expect(window.location.search).toBe(jobSearch)
  expectArchiveMenu()
  await vi.waitFor(() => expect(document.title).toBe('직업 통계 - DFragon 디프래곤'))
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
  await vi.waitFor(() =>
    expect(container.querySelector('footer .site-footer-details')?.textContent).toMatch(
      `캐릭터 ${SET_STATS.sampleSize}, 마지막 업데이트 `
    )
  )
})

it('패치 후 스킬 변화 주소를 직접 열면 아카이브에서 주소의 전직으로 두 날짜 통계를 받는다', async () => {
  serveJobStats()
  server.use(patchSkillVisibilityHandler({ hidden: [], shown: [] }))
  const [job] = RANKING_JOBS
  const [, grow] = job!.grows
  const jobSearch = `?jobId=${job!.jobId}&jobGrowId=${grow!.jobGrowId}`
  window.history.replaceState(null, '', `/stats/skills-before-after${jobSearch}`)
  await act(async () => root.render(<WebApp host={host} />))

  const prefix = `/closed/${job!.jobId}/${grow!.jobGrowId}`
  await vi.waitFor(() =>
    expect(archiveRequests().toSorted()).toEqual([
      `${prefix}.all.2026-12-02.skills.v1.json`,
      `${prefix}.all.2026-12-03.skills.v1.json`,
      `${prefix}.visibility.v1.json`
    ])
  )
  expect(currentMenu()).toBe('아카이브')
  expect(requestedPaths('/stats/skills')).toHaveLength(0)
  expect(requestedPaths('/stats/settings')).toHaveLength(0)
  expect(window.location.search).toBe(jobSearch)
  expectArchiveMenu()
  await vi.waitFor(() => expect(document.title).toBe('패치 후 스킬 변화 - DFragon 디프래곤'))
  expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')

  const skillCompareLinks = [...container.querySelectorAll<HTMLAnchorElement>('main a')].filter(
    (link) => link.textContent?.includes('스킬 비교')
  )
  expect(skillCompareLinks).toHaveLength(1)
  const [skillCompareLink] = skillCompareLinks
  expect(skillCompareLink!.getAttribute('href')).toBe('/skill-code')
  expect(skillCompareLink!.target).toBe('_blank')
  expect(skillCompareLink!.relList.contains('noopener')).toBe(true)
})

it('직업 통계의 무기 막대를 누르면 그 itemId로 거른 랭킹 주소로 가고, 새로 열어도 같은 아이템으로 랭킹을 받는다', async () => {
  serveJobStats()
  const [job] = RANKING_JOBS
  window.history.replaceState(null, '', `/stats/jobs?jobId=${job!.jobId}`)
  await act(async () => root.render(<WebApp host={host} />))

  const weaponLink = await vi.waitFor(() => {
    const link = container.querySelector<HTMLAnchorElement>('section[aria-label="무기"] a')
    expect(link).not.toBeNull()

    return link!
  })
  await act(async () => weaponLink.click())
  await waitForPath('/find')
  expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({
    jobId: job!.jobId,
    jobGrowId: job!.grows[0]!.jobGrowId,
    itemIds: 'weapon-1'
  })

  await act(async () => root.unmount())
  root = createRoot(container)
  window.history.replaceState(null, '', `/find?itemIds=${encodeURIComponent('weapon-1,ring-1')}`)
  await act(async () => root.render(<WebApp host={host} />))
  await vi.waitFor(() => {
    expect(rankingRequests().map(({ searchParams }) => searchParams.get('itemIds'))).toContain(
      'weapon-1,ring-1'
    )
  })
})
