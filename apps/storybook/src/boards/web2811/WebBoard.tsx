import { ChevronDownIcon, CloseIcon, SearchIcon, ViewfinderIcon } from '@dfragon/ui'
import { PRODUCT_NAME } from '@dfragon/lib'
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CHARACTER_PAGE_PATHS } from '#entities/character'
import { useNavigate, useRouterState } from '#testing/test-support/test-router'
import { CharacterDetailScreen, parseCharacterTabSearch } from '#pages/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { CharacterSearchScreen, parseCharacterSearch } from '#pages/character-search'
import { SoulPriceBox } from '#pages/home'
import { PrivacyPage, TermsPage } from '#pages/legal'
import { CharacterSearchBox, TodayGrade, useTodayGrade } from '#widgets/global-bar'
import { SiteFooter } from '#widgets/site-footer'
import { BoardFeed } from './BoardFeed'
import { BoardBlog, type PostId } from './BoardBlog'
import './web2811.css'

const SCREEN_LABELS = {
  home: '홈',
  blog: '블로그',
  search: '캐릭터 검색',
  character: '캐릭터 상세',
  prices: '소울 결정 가격'
}

const LEGAL_LABELS = {
  '/terms': '이용약관',
  '/privacy': '개인정보처리방침'
}
const SIMULATOR_LABEL = '장비 시뮬레이터'

export type WebScreen = keyof typeof SCREEN_LABELS

type NavItem = {
  label: string
  screen?: WebScreen
  beta?: boolean
  Icon?: typeof SearchIcon
}
export type CharacterRole = 'dealer' | 'buffer'
type CharacterTab = NonNullable<ReturnType<typeof parseCharacterTabSearch>['tab']>

const CHARACTER_IDENTITIES = {
  dealer: storyCharacterDetail('dealer').character,
  buffer: storyCharacterDetail('buffer').character
}

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: '캐릭터',
    items: [
      { label: SCREEN_LABELS.search, screen: 'search', Icon: SearchIcon },
      { label: '조건 검색' },
      { label: '모험단' },
      { label: '멀티서치', Icon: ViewfinderIcon }
    ]
  },
  {
    label: '장비',
    items: [
      { label: SIMULATOR_LABEL },
      { label: '마법부여' },
      { label: '마부 현황' },
      { label: '숨은 에소찾기' },
      { label: SCREEN_LABELS.prices, screen: 'prices' }
    ]
  },
  { label: '미궁', items: [{ label: '미궁 지도', beta: true }] },
  { label: '통계, 아카이브', items: [{ label: '통계' }, { label: '아카이브' }] }
]

function Navigation({
  screen,
  onSelect
}: {
  screen: WebScreen | null
  onSelect: (screen: WebScreen) => void
}): React.JSX.Element {
  function renderItem({ label, screen: target, beta, Icon }: NavItem): React.JSX.Element {
    const current = screen === target || (screen === 'character' && target === 'search')

    function selectItem(): void {
      if (target !== undefined) {
        onSelect(target)
      }
    }

    return (
      <button
        key={label}
        type="button"
        className="web2811-nav-item"
        aria-current={current ? 'page' : undefined}
        disabled={target === undefined}
        onClick={selectItem}
      >
        <span className="web2811-nav-label">
          {Icon !== undefined && <Icon />}
          {label}
        </span>
        {beta && <span className="web2811-badge web2811-badge-beta">Beta</span>}
      </button>
    )
  }

  return (
    <nav className="web2811-nav" aria-label="사이트 메뉴">
      <div className="web2811-nav-primary">
        {renderItem({ label: SCREEN_LABELS.home, screen: 'home' })}
        {renderItem({ label: SCREEN_LABELS.blog, screen: 'blog' })}
      </div>
      {GROUPS.map((group) => (
        <details className="web2811-nav-group" key={group.label} open>
          <summary>
            <ChevronDownIcon className="web2811-chevron" />
            {group.label}
          </summary>
          <ul>
            {group.items.map((item) => (
              <li key={item.label}>{renderItem(item)}</li>
            ))}
          </ul>
        </details>
      ))}
    </nav>
  )
}

function BoardCharacter({
  role,
  initialTab,
  simulatorInSummary
}: {
  role: CharacterRole
  initialTab: CharacterTab
  simulatorInSummary: boolean
}): React.JSX.Element {
  const [tab, setTab] = useState(initialTab)
  const [refreshGroup, setRefreshGroup] = useState<HTMLElement | null>(null)
  const detail = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { serverId, characterId } = CHARACTER_IDENTITIES[role]

  useLayoutEffect(() => {
    const root = detail.current
    if (!simulatorInSummary || root === null) {
      return
    }

    function findRefreshGroup(): void {
      setRefreshGroup(root?.querySelector('[aria-label="캐릭터 요약"] time')?.parentElement ?? null)
    }

    findRefreshGroup()
    const observer = new MutationObserver(findRefreshGroup)
    observer.observe(root, { childList: true, subtree: true })

    return () => observer.disconnect()
  }, [simulatorInSummary])

  async function openSimulator(event: React.MouseEvent<HTMLAnchorElement>): Promise<void> {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }

    event.preventDefault()
    await navigate({ to: CHARACTER_PAGE_PATHS.simulator, params: { serverId, characterId } })
  }

  return (
    <div className="web2811-character" ref={detail}>
      <CharacterDetailScreen
        serverId={serverId}
        characterId={characterId}
        tab={tab}
        onTabChange={setTab}
      />
      {refreshGroup !== null &&
        createPortal(
          <a
            className="web2811-summary-simulator focus-ring"
            href={`/c/${encodeURIComponent(serverId)}/${encodeURIComponent(characterId)}/simulator`}
            onClick={openSimulator}
          >
            {SIMULATOR_LABEL}
          </a>,
          refreshGroup
        )}
    </div>
  )
}

export function WebBoard({
  initialScreen,
  role = 'dealer',
  initiallyOpen = false,
  simulatorInSummary = false
}: {
  initialScreen: WebScreen
  role?: CharacterRole
  initiallyOpen?: boolean
  simulatorInSummary?: boolean
}): React.JSX.Element {
  const [screen, setScreen] = useState(initialScreen)
  const [post, setPost] = useState<PostId>('multisearch-ocr')
  const [characterTab, setCharacterTab] = useState<CharacterTab>('equipment')
  const [drawerOpen, setDrawerOpen] = useState(initiallyOpen)
  const navigate = useNavigate()
  const path = useRouterState({ select: ({ location }) => location.pathname })
  const routeSearch = useRouterState({ select: ({ location }) => location.search })
  const navigationId = useId()
  const drawer = useRef<HTMLDialogElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const main = useRef<HTMLElement>(null)
  const grade = useTodayGrade()

  useLayoutEffect(() => {
    const dialog = drawer.current
    if (!drawerOpen || dialog === null) {
      return
    }

    const mobile = window.matchMedia('(width <= 639px)')

    function closeOnDesktop(): void {
      if (!mobile.matches) {
        setDrawerOpen(false)
      }
    }

    if (!mobile.matches) {
      closeOnDesktop()

      return
    }

    dialog.showModal()
    mobile.addEventListener('change', closeOnDesktop)

    return () => {
      mobile.removeEventListener('change', closeOnDesktop)
      dialog.close()
    }
  }, [drawerOpen])

  function closeDrawer(): void {
    setDrawerOpen(false)
    requestAnimationFrame(() => menuButton.current?.focus())
  }

  async function selectScreen(next: WebScreen): Promise<void> {
    setScreen(next)
    setDrawerOpen(false)
    window.scrollTo(0, 0)
    if (drawerOpen) {
      requestAnimationFrame(() => main.current?.focus({ preventScroll: true }))
    }

    if (path !== '/') {
      await navigate({ to: '/' })
    }
  }

  function openPost(id: PostId): void {
    setPost(id)
    selectScreen('blog')
  }

  function openOath(): void {
    setCharacterTab('oath')
    selectScreen('character')
  }

  const character = CHARACTER_IDENTITIES[role]
  const alternateRole = role === 'dealer' ? 'buffer' : 'dealer'
  const alternateCharacter = CHARACTER_IDENTITIES[alternateRole]
  const characterRoute = [character, alternateCharacter].find(
    (candidate) => path === `/c/${candidate.serverId}/${candidate.characterId}`
  )
  const screenOutsideSearch = characterRoute !== undefined ? 'character' : screen
  const selectedScreen = path === '/search' ? 'search' : screenOutsideSearch
  const selectedRole = characterRoute === alternateCharacter ? alternateRole : role

  const legalPage = path === '/terms' || path === '/privacy'
  const screenLabel = legalPage ? LEGAL_LABELS[path] : SCREEN_LABELS[selectedScreen]
  const navigationScreen = legalPage ? null : selectedScreen

  function openHome(): void {
    selectScreen('home')
  }

  function openDrawer(): void {
    setDrawerOpen(true)
  }

  function cancelDrawer(event: React.SyntheticEvent<HTMLDialogElement>): void {
    event.preventDefault()
    closeDrawer()
  }

  function dismissDrawerOnBackdrop(event: React.MouseEvent<HTMLDialogElement>): void {
    if (event.target === drawer.current) {
      closeDrawer()
    }
  }

  function renderScreen(): ReactNode {
    if (path === '/terms') {
      return <TermsPage />
    }

    if (path === '/privacy') {
      return <PrivacyPage />
    }

    switch (selectedScreen) {
      case 'home':
        return <BoardFeed onRead={openPost} onOpenOath={openOath} />
      case 'blog':
        return <BoardBlog postId={post} onRead={openPost} />
      case 'character': {
        const tab = parseCharacterTabSearch(routeSearch).tab ?? characterTab

        return (
          <BoardCharacter
            key={`${selectedRole}/${tab}`}
            role={selectedRole}
            initialTab={tab}
            simulatorInSummary={simulatorInSummary}
          />
        )
      }
      case 'search':
        return (
          <>
            <div className="web2811-entry">
              {path !== '/search' && <h1>{SCREEN_LABELS.search}</h1>}
              <CharacterSearchBox size="large" />
            </div>
            {path === '/search' && (
              <CharacterSearchScreen query={parseCharacterSearch(routeSearch)} />
            )}
          </>
        )
      case 'prices':
        return (
          <section className="web2811-entry">
            <SoulPriceBox />
          </section>
        )
    }
  }

  function brand(): React.JSX.Element {
    return (
      <button type="button" className="web2811-brand" onClick={openHome}>
        {PRODUCT_NAME}
      </button>
    )
  }

  return (
    <div className="web2811">
      <header className="web2811-mobile-bar">
        <div className="web2811-brand-group">
          <button
            ref={menuButton}
            type="button"
            aria-label="사이트 메뉴 열기"
            aria-haspopup="dialog"
            aria-controls={navigationId}
            aria-expanded={drawerOpen}
            className="web2811-icon-button"
            onClick={openDrawer}
          >
            <span className="web2811-menu-lines" aria-hidden="true" />
          </button>
          {brand()}
        </div>
        <div className="web2811-brand-group">
          <span>{screenLabel}</span>
          <TodayGrade grade={grade} />
        </div>
      </header>

      <div className="web2811-layout">
        <aside className="web2811-sidebar">
          <div className="web2811-sidebar-inner">
            <header className="web2811-sidebar-head">
              {brand()}
              <TodayGrade grade={grade} />
            </header>
            <Navigation screen={navigationScreen} onSelect={selectScreen} />
          </div>
        </aside>

        <main className="web2811-main" ref={main} tabIndex={-1}>
          <div className="web2811-frame">{renderScreen()}</div>
        </main>
      </div>

      <div className="web2811-footer">
        <SiteFooter />
        <span className="web2811-build num">dev</span>
      </div>

      <dialog
        className="web2811-drawer"
        aria-label="사이트 메뉴"
        id={navigationId}
        ref={drawer}
        onCancel={cancelDrawer}
        onClick={dismissDrawerOnBackdrop}
      >
        <div className="web2811-sidebar-inner">
          <header className="web2811-sidebar-head">
            {brand()}
            <div className="web2811-brand-group">
              <TodayGrade grade={grade} />
              <button
                type="button"
                className="web2811-icon-button"
                aria-label="사이트 메뉴 닫기"
                onClick={closeDrawer}
              >
                <CloseIcon className="web2811-chevron" />
              </button>
            </div>
          </header>
          <Navigation screen={navigationScreen} onSelect={selectScreen} />
        </div>
      </dialog>
    </div>
  )
}
