import { PRODUCT_NAME } from '@dfragon/lib'
import {
  AdventureIcon,
  BlogIcon,
  Button,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  EnchantIcon,
  EnchantStatusIcon,
  EpicSoulIcon,
  FilterIcon,
  HomeIcon,
  IconButton,
  SearchIcon,
  SimulatorIcon,
  SoulPriceIcon,
  ViewfinderIcon
} from '@dfragon/ui'
import { type MouseEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { TodayGrade } from '#widgets/global-bar'
import { SiteFooter } from '#widgets/site-footer'
import { ACCOUNT_PROFILE, type Page } from './adventure2876.data'

type NavItem = Readonly<{
  label: string
  active?: boolean
  Icon: typeof SearchIcon
}>

type NavGroup = Readonly<{
  label: string
  items: readonly NavItem[]
}>

const MOBILE_QUERY = '(width < 640px)'
const HOME_ITEM: NavItem = { label: '홈', Icon: HomeIcon }
const BLOG_ITEM: NavItem = { label: '블로그', Icon: BlogIcon }

const MENU_GROUPS: readonly NavGroup[] = [
  {
    label: '캐릭터',
    items: [
      { label: '캐릭터 검색', Icon: SearchIcon },
      { label: '조건 검색', Icon: FilterIcon },
      { label: '모험단', active: true, Icon: AdventureIcon },
      { label: '멀티서치', Icon: ViewfinderIcon }
    ]
  },
  {
    label: '장비',
    items: [
      { label: '장비 시뮬레이터', Icon: SimulatorIcon },
      { label: '마법부여', Icon: EnchantIcon },
      { label: '마부 현황', Icon: EnchantStatusIcon },
      { label: '숨은 에소찾기', Icon: EpicSoulIcon },
      { label: '소울 결정 가격', Icon: SoulPriceIcon }
    ]
  }
]

export function DiscordMark(): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className="size-icon-sm shrink-0"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d="M19.54 5.38A16.3 16.3 0 0 0 15.5 4.1c-.18.31-.38.73-.52 1.07a15.1 15.1 0 0 0-4.54 0c-.14-.34-.35-.76-.53-1.07a16.2 16.2 0 0 0-4.05 1.28C3.31 9.21 2.61 12.95 2.96 16.64a16.5 16.5 0 0 0 4.96 2.52c.4-.55.76-1.14 1.06-1.76-.59-.22-1.15-.5-1.68-.81.14-.1.28-.21.41-.32 3.24 1.51 6.76 1.51 9.96 0 .13.11.27.22.41.32-.53.31-1.09.59-1.68.81.3.62.66 1.21 1.06 1.76a16.4 16.4 0 0 0 4.96-2.52c.41-4.27-.7-7.98-2.88-11.26ZM9.53 14.37c-.96 0-1.75-.88-1.75-1.97 0-1.08.77-1.97 1.75-1.97.98 0 1.76.89 1.75 1.97 0 1.09-.77 1.97-1.75 1.97Zm6.36 0c-.96 0-1.75-.88-1.75-1.97 0-1.08.77-1.97 1.75-1.97.98 0 1.76.89 1.75 1.97 0 1.09-.77 1.97-1.75 1.97Z" />
    </svg>
  )
}

export function DiscordLoginButton({
  size = 'sm',
  compact = false,
  onClick
}: {
  size?: 'sm' | 'md'
  compact?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <Button size={size} variant="primary" onClick={onClick}>
      <DiscordMark />
      {compact ? 'Discord 로그인' : 'Discord로 로그인'}
    </Button>
  )
}

function SidebarNav({ onOpenAdventure }: { onOpenAdventure: () => void }): React.JSX.Element {
  function renderItem(item: NavItem): React.JSX.Element {
    const { Icon } = item
    const active = item.active === true

    return (
      <button
        key={item.label}
        type="button"
        aria-current={active ? 'page' : undefined}
        disabled={!active}
        className="site-nav-item adv2876-nav-button focus-ring-inset"
        onClick={active ? onOpenAdventure : undefined}
      >
        <Icon aria-hidden="true" className="site-nav-icon" />
        {item.label}
      </button>
    )
  }

  return (
    <nav className="site-nav" aria-label="사이트 메뉴">
      {renderItem(HOME_ITEM)}
      {MENU_GROUPS.map((group) => (
        <details key={group.label} className="site-nav-group" open>
          <summary className="focus-ring-inset">
            <ChevronDownIcon aria-hidden="true" className="site-nav-chevron" />
            {group.label}
          </summary>
          <ul>
            {group.items.map((item) => (
              <li key={item.label}>{renderItem(item)}</li>
            ))}
          </ul>
        </details>
      ))}
      <div className="site-nav-group">{renderItem(BLOG_ITEM)}</div>
    </nav>
  )
}

function AccountPopover({
  page,
  onMyAdventure,
  onAccountSettings,
  onLogout
}: {
  page: Page
  onMyAdventure: () => void
  onAccountSettings: () => void
  onLogout: () => void
}): React.JSX.Element {
  const isMyAdventure =
    page === 'combined' ||
    page === 'grouped' ||
    page === 'manage' ||
    page === 'settings' ||
    page === 'unlinked' ||
    page === 'verification' ||
    page === 'error' ||
    page === 'preview'

  return (
    <div role="menu" aria-label="계정 메뉴" className="popover adv2876-account-menu">
      <div className="adv2876-account-header">
        <span aria-hidden="true" className="adv2876-avatar">
          {ACCOUNT_PROFILE.initial}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold text-fg">{ACCOUNT_PROFILE.name}</span>
          <span className="text-xs text-fg-subtle">Discord</span>
        </span>
      </div>
      <button
        type="button"
        role="menuitem"
        aria-current={isMyAdventure ? 'page' : undefined}
        className="adv2876-menu-item focus-ring-inset"
        onClick={onMyAdventure}
      >
        <AdventureIcon aria-hidden="true" className="size-icon-sm text-fg-muted" />내 모험단
      </button>
      <button
        type="button"
        role="menuitem"
        aria-current={page === 'account' ? 'page' : undefined}
        className="adv2876-menu-item focus-ring-inset"
        onClick={onAccountSettings}
      >
        계정 설정
      </button>
      <div className="adv2876-menu-divider" />
      <button
        type="button"
        role="menuitem"
        className="adv2876-menu-item adv2876-menu-item-danger focus-ring-inset"
        onClick={onLogout}
      >
        로그아웃
      </button>
    </div>
  )
}

function breadcrumbsOf(page: Page, activeGuildLabel: string): readonly string[] {
  switch (page) {
    case 'guest':
      return ['모험단']
    case 'terms':
      return ['계정', '가입 약관']
    case 'account':
      return ['계정', '계정 설정']
    case 'unlinked':
      return ['내 모험단', '모험단 연동']
    case 'verification':
      return ['내 모험단', '모험단 인증']
    case 'error':
      return ['내 모험단', '모험단 인증']
    case 'combined':
      return ['내 모험단', '전체 보기']
    case 'grouped':
      return ['내 모험단', '전체 보기', '그룹']
    case 'manage':
      return ['내 모험단', activeGuildLabel]
    case 'settings':
      return ['내 모험단', activeGuildLabel, '공개 및 숙제 설정']
    case 'public':
      return ['모험단', activeGuildLabel]
    case 'preview':
      return ['내 모험단', activeGuildLabel, '공개 미리보기']
  }
}

export function AdventureShell({
  page,
  activeGuildLabel,
  onNavigate,
  children
}: {
  page: Page
  activeGuildLabel: string
  onNavigate: (next: Page) => void
  children: ReactNode
}): React.JSX.Element {
  const isGuest = page === 'guest' || page === 'terms' || page === 'public'
  const [menuOpen, setMenuOpen] = useState(page === 'account')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawerId = useId()
  const drawerRef = useRef<HTMLDialogElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const dialog = drawerRef.current

    if (!drawerOpen || dialog === null) {
      return
    }

    const mobile = window.matchMedia(MOBILE_QUERY)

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

  function openDrawer(): void {
    setDrawerOpen(true)
  }

  function closeDrawer(): void {
    setDrawerOpen(false)
    requestAnimationFrame(() => menuButtonRef.current?.focus())
  }

  function handleCancelDrawer(event: React.SyntheticEvent<HTMLDialogElement>): void {
    event.preventDefault()
    closeDrawer()
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>): void {
    if (event.target === drawerRef.current) {
      closeDrawer()
    }
  }

  function handleOpenAdventure(): void {
    setDrawerOpen(false)
    setMenuOpen(false)
    onNavigate(isGuest ? 'guest' : 'combined')
  }

  function handleStartLogin(): void {
    setDrawerOpen(false)
    onNavigate('terms')
  }

  function handleToggleAccountMenu(): void {
    setMenuOpen((current) => !current)
  }

  function handleGoMyAdventure(): void {
    setMenuOpen(false)
    onNavigate('combined')
  }

  function handleGoAccountSettings(): void {
    setMenuOpen(false)
    onNavigate('account')
  }

  function handleLogout(): void {
    setMenuOpen(false)
    onNavigate('guest')
  }

  const crumbs = breadcrumbsOf(page, activeGuildLabel)

  return (
    <div className="site-frame adv2876">
      <div className="site-workspace">
        <header className="site-mobile-header">
          <div className="site-brand-group">
            <IconButton
              ref={menuButtonRef}
              type="button"
              size="sm"
              aria-label="사이트 메뉴 열기"
              aria-haspopup="dialog"
              aria-controls={drawerId}
              aria-expanded={drawerOpen}
              icon={<span className="site-menu-icon" />}
              onClick={openDrawer}
            />
            <button type="button" className="site-brand focus-ring" onClick={handleOpenAdventure}>
              {PRODUCT_NAME}
            </button>
          </div>
          <div className="adv2876-mobile-account">
            <TodayGrade grade={85} />
            {isGuest ? (
              <DiscordLoginButton size="sm" compact onClick={handleStartLogin} />
            ) : (
              <div className="adv2876-account-anchor">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="계정 메뉴"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={handleToggleAccountMenu}
                >
                  <span aria-hidden="true" className="adv2876-avatar">
                    {ACCOUNT_PROFILE.initial}
                  </span>
                  <ChevronDownIcon className="size-icon-sm" />
                </Button>
                {menuOpen && (
                  <AccountPopover
                    page={page}
                    onMyAdventure={handleGoMyAdventure}
                    onAccountSettings={handleGoAccountSettings}
                    onLogout={handleLogout}
                  />
                )}
              </div>
            )}
          </div>
        </header>

        <aside className="site-sidebar">
          <div className="site-sidebar-inner">
            <header className="site-sidebar-header">
              <button type="button" className="site-brand focus-ring" onClick={handleOpenAdventure}>
                {PRODUCT_NAME}
              </button>
              <TodayGrade grade={85} />
            </header>
            <SidebarNav onOpenAdventure={handleOpenAdventure} />
          </div>
        </aside>

        <div className="site-content">
          <main ref={mainRef} tabIndex={-1} className="site-main">
            <div
              className={`site-panels @container/adventure ${page === 'guest' ? 'site-panel-fill' : ''}`}
            >
              <header className="site-panel adv2876-topbar" aria-label="화면 경로 및 계정">
                <div className="adv2876-crumb">
                  {crumbs.map((label, index) => {
                    const last = index === crumbs.length - 1

                    return (
                      <span key={`${index}/${label}`} className="inline-flex items-center gap-1">
                        {index > 0 && (
                          <ChevronRightIcon aria-hidden="true" className="size-3 text-fg-subtle" />
                        )}
                        <span className={last ? 'adv2876-crumb-current' : undefined}>{label}</span>
                      </span>
                    )
                  })}
                </div>
                <div className="adv2876-account-anchor">
                  {isGuest ? (
                    <DiscordLoginButton size="sm" onClick={handleStartLogin} />
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="계정 메뉴"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={handleToggleAccountMenu}
                      >
                        <span aria-hidden="true" className="adv2876-avatar">
                          {ACCOUNT_PROFILE.initial}
                        </span>
                        <span className="font-semibold text-fg">{ACCOUNT_PROFILE.name}</span>
                        <ChevronDownIcon className="size-icon-sm text-fg-muted" />
                      </Button>
                      {menuOpen && (
                        <AccountPopover
                          page={page}
                          onMyAdventure={handleGoMyAdventure}
                          onAccountSettings={handleGoAccountSettings}
                          onLogout={handleLogout}
                        />
                      )}
                    </>
                  )}
                </div>
              </header>
              {page === 'guest' ? (
                <section className="site-panel flex grow flex-col items-center justify-center gap-3 p-4">
                  <img src="/icons/dfragon-192.png" alt="" width={64} height={64} />
                  <h1 className="screen-title text-center">로그인이 필요합니다.</h1>
                  <DiscordLoginButton size="md" onClick={handleStartLogin} />
                </section>
              ) : (
                children
              )}
            </div>
          </main>
        </div>
      </div>

      <div className="site-footer">
        <SiteFooter />
        <span className="site-footer-details num">dev</span>
      </div>

      <dialog
        id={drawerId}
        ref={drawerRef}
        className="site-drawer"
        aria-label="사이트 메뉴"
        onCancel={handleCancelDrawer}
        onClick={handleBackdropClick}
      >
        <div className="site-sidebar-inner">
          <header className="site-sidebar-header">
            <button type="button" className="site-brand focus-ring" onClick={handleOpenAdventure}>
              {PRODUCT_NAME}
            </button>
            <div className="site-brand-group">
              <TodayGrade grade={85} />
              <IconButton
                size="sm"
                type="button"
                aria-label="사이트 메뉴 닫기"
                icon={<CloseIcon className="size-icon-sm" />}
                onClick={closeDrawer}
              />
            </div>
          </header>
          <SidebarNav onOpenAdventure={handleOpenAdventure} />
        </div>
      </dialog>
    </div>
  )
}
