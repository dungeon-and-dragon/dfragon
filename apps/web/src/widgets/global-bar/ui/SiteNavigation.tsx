import { PRODUCT_NAME } from '@dfragon/lib'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  AdventureIcon,
  PlusIcon,
  Collapsible,
  MotionChevron,
  CloseIcon,
  CopyIcon,
  Drawer,
  EnchantIcon,
  EnchantStatusIcon,
  EpicSoulIcon,
  FilterIcon,
  HomeIcon,
  IconButton,
  MonitorIcon,
  PinIcon,
  SearchIcon,
  SimulatorIcon,
  SoulPriceIcon,
  ViewfinderIcon
} from '@dfragon/ui'
import { Link, type LinkProps, useLinkProps, useLocation } from '@tanstack/react-router'
import {
  type MouseEvent,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { useIsScreenSharing } from '#features/capture-search'
import { isMultisearchPath, NEW_TAB_LINK } from '#shared/lib/navigation'
import { useTodayGrade } from '#widgets/global-bar/api/useTodayGrade'
import { CharacterSearchBox } from './CharacterSearchBox'
import { SiteAccount, SiteAccountBar } from './SiteAccount'
import { TodayGrade } from './TodayGrade'

type MenuItem = {
  label: string
  to: NonNullable<LinkProps['to']>
  currentOn?: RegExp
  Icon: typeof SearchIcon
}

const MOBILE_QUERY = '(width < 768px)'
const ADVENTURE_PATH = /^\/adventures(?:\/|$)/
const CHARACTER_DETAIL_PATH = /^\/c\/[^/]+\/[^/]+\/?$/
const CHARACTER_SIMULATOR_PATH = /^\/c\/[^/]+\/[^/]+\/simulator\/?$/
const CLEAR_PATH = /^\/clears(?:\/|$)/
const PROFESSIONS_PATH = /^\/professions(?:\/|$)/
const SEARCH_ITEMS: readonly MenuItem[] = [
  { label: '통합 검색', to: '/', currentOn: CHARACTER_DETAIL_PATH, Icon: SearchIcon },
  { label: '조건 검색', to: '/find', Icon: FilterIcon },
  { label: '멀티서치', to: '/lab/multisearch', Icon: ViewfinderIcon }
]
const ADVENTURE: MenuItem = {
  label: '내 모험단',
  to: '/adventures',
  currentOn: ADVENTURE_PATH,
  Icon: AdventureIcon
}
const TOOL_ITEMS: readonly MenuItem[] = [
  {
    label: '장비 시뮬레이터',
    to: '/simulator',
    currentOn: CHARACTER_SIMULATOR_PATH,
    Icon: SimulatorIcon
  },
  { label: '스킬 비교', to: '/skill-code', Icon: CopyIcon },
  { label: '마법부여', to: '/lab/enchants', Icon: EnchantIcon },
  { label: '강화, 증폭 기댓값 계산기', to: '/amplify', Icon: PlusIcon }
]
const ARCHIVE: MenuItem = { label: '아카이브', to: '/archive', Icon: PinIcon }
const MORE_ITEMS: readonly MenuItem[] = [
  { label: '숨은 에소찾기', to: '/lab/epic-souls', Icon: EpicSoulIcon },
  { label: '마부 현황', to: '/lab/auction-orbs', Icon: EnchantStatusIcon },
  { label: '활동 기록', to: '/lab/activity', Icon: MonitorIcon },
  { label: '소울 결정 가격', to: '/soul-prices', Icon: SoulPriceIcon },
  { label: '전문직업 계산기', to: '/professions', currentOn: PROFESSIONS_PATH, Icon: PlusIcon },
  { label: '던전앤라이프', to: '/dungeon-life', Icon: HomeIcon },
  ARCHIVE
]
const MENU_ITEMS = [...SEARCH_ITEMS, ADVENTURE, ...TOOL_ITEMS, ...MORE_ITEMS]

function currentItem(path: string): MenuItem | undefined {
  if (CLEAR_PATH.test(path) || path === '/stats/jobs' || path === '/stats/skills-before-after') {
    return ARCHIVE
  }

  return MENU_ITEMS.find(({ to, currentOn }) => {
    return to === path || currentOn?.test(path) === true
  })
}

function Brand({
  openInNewTab = false,
  onClick
}: {
  openInNewTab?: boolean
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <Link
      to="/"
      activeOptions={{ exact: true, includeSearch: false }}
      aria-label={`${PRODUCT_NAME} 첫 화면`}
      className="site-brand focus-ring"
      onClick={onClick}
      {...(openInNewTab ? NEW_TAB_LINK : undefined)}
    >
      <img src="/icons/dfragon-logo.svg" alt="" width={136} height={32} />
    </Link>
  )
}

function NavigationLink({
  item,
  current,
  onClick
}: {
  item: MenuItem
  current: boolean
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const { Icon } = item
  const link = useLinkProps({ to: item.to, onClick })

  return (
    <a
      {...link}
      aria-current={current ? 'page' : undefined}
      className="site-nav-item focus-ring-inset"
    >
      <Icon aria-hidden="true" className="site-nav-icon" />
      {item.label}
    </a>
  )
}

function useMoreMenu(path: string, defaultOpen: boolean) {
  const [open, setOpen] = useState(defaultOpen)
  const [previousPath, setPreviousPath] = useState(path)

  if (previousPath !== path) {
    setPreviousPath(path)
    setOpen(defaultOpen)
  }

  return { open, onOpenChange: setOpen }
}

function Navigation({
  more,
  current,
  grade,
  onClick
}: {
  more: ReturnType<typeof useMoreMenu>
  current: MenuItem | undefined
  grade: number | null
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const moreId = useId()

  function renderItems(items: readonly MenuItem[]) {
    return (
      <ul>
        {items.map((item) => (
          <li key={item.to}>
            <NavigationLink item={item} current={current === item} onClick={onClick} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <nav className="site-nav" aria-label="사이트 메뉴">
      <div className="site-nav-group">
        <h2 className="site-nav-title">검색</h2>
        {renderItems(SEARCH_ITEMS)}
      </div>
      <NavigationLink item={ADVENTURE} current={current === ADVENTURE} onClick={onClick} />
      <div className="site-nav-group">
        <h2 className="site-nav-title">도구</h2>
        {renderItems(TOOL_ITEMS)}
      </div>
      <Collapsible.Root className="site-nav-more" {...more}>
        <Collapsible.Trigger
          aria-controls={moreId}
          className="site-nav-more-trigger focus-ring-inset"
        >
          <svg aria-hidden="true" className="size-icon-sm" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="4" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="20" cy="12" r="1.5" />
          </svg>
          더보기
          <span className="site-nav-count num" aria-hidden="true">
            {formatNumber(MORE_ITEMS.length)}
          </span>
          <MotionChevron variant="flip" aria-hidden="true" className="size-icon-sm ml-auto" />
        </Collapsible.Trigger>
        <Collapsible.Panel id={moreId} keepMounted inert={!more.open}>
          {renderItems(MORE_ITEMS)}
        </Collapsible.Panel>
      </Collapsible.Root>
      <div className="mt-2 px-1 text-right">
        <TodayGrade grade={grade} />
      </div>
    </nav>
  )
}

export function SiteNavigation({ main }: { main: RefObject<HTMLElement | null> }) {
  const grade = useTodayGrade()
  const { pathname, href } = useLocation()
  const path = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname
  const current = currentItem(path)
  const showSearch = path !== '/' && path !== '/simulator'
  const isMultisearch = isMultisearchPath(pathname)
  const isScreenSharing = useIsScreenSharing()
  const openBrandInNewTab = isMultisearch && isScreenSharing
  const currentInMore = current !== undefined && MORE_ITEMS.includes(current)
  const desktopMore = useMoreMenu(path, currentInMore)
  const mobileMore = useMoreMenu(path, currentInMore)
  const menuId = useId()
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [nativeMenu, setNativeMenu] = useState<HTMLDialogElement | null>()
  const [openedAt, setOpenedAt] = useState(href)
  const [open, setOpen] = useState(false)

  if (open && openedAt !== href) {
    setOpen(false)
  }

  // 명령 버튼으로 이미 연 메뉴는 첫 닫기까지 같은 DOM과 포커스를 유지한다.
  const adoptMenu = useCallback((dialog: HTMLDialogElement | null) => {
    if (dialog !== null) {
      setNativeMenu(dialog.open ? dialog : null)
      setOpen(dialog.open)
    }
  }, [])

  function dismissNative(event: React.SyntheticEvent): void {
    event.preventDefault()
    setOpen(false)
  }

  function dismissFromBackdrop(event: MouseEvent<HTMLDialogElement>): void {
    const dialog = event.currentTarget

    if (dialog.closedBy === 'any' || event.target !== dialog) {
      return
    }

    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    const { clientX, clientY } = event

    if (clientX < left || clientX >= right || clientY < top || clientY >= bottom) {
      dismissNative(event)
    }
  }

  const returnFocus = useCallback(() => {
    if (openedAt === href && window.matchMedia(MOBILE_QUERY).matches) {
      return true
    }

    // Base UI는 tabIndex가 음수인 요소 안의 첫 링크로 이동하므로 본문에 직접 포커스한다.
    queueMicrotask(() => main.current?.focus({ preventScroll: true }))

    return false
  }, [href, openedAt, main])

  useLayoutEffect(() => {
    if (!nativeMenu || open) {
      return
    }

    const transitions = nativeMenu.getAnimations().map((animation) => animation.finished)
    let cancelled = false

    Promise.allSettled(transitions).then(() => {
      if (cancelled) {
        return
      }

      nativeMenu.close()
      setNativeMenu(null)

      if (returnFocus()) {
        menuButton.current?.focus({ preventScroll: true })
      }
    })

    return () => {
      cancelled = true
    }
  }, [nativeMenu, open, returnFocus])

  function changeOpen(next: boolean): void {
    if (next) {
      setOpenedAt(href)
    }

    setOpen(next)
  }

  useEffect(() => {
    if (!open) {
      return
    }

    const mobile = window.matchMedia(MOBILE_QUERY)
    function onWidthChange(): void {
      if (!mobile.matches) {
        setOpen(false)
      }
    }

    onWidthChange()
    mobile.addEventListener('change', onWidthChange)

    return () => mobile.removeEventListener('change', onWidthChange)
  }, [open])

  function selectFromDrawer(event: MouseEvent<HTMLAnchorElement>): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }

    if (event.currentTarget.href === window.location.href) {
      event.preventDefault()
      setOpen(false)
    }
  }

  const native = nativeMenu !== null
  const openCommand = native
    ? { commandfor: menuId, command: 'show-modal', 'aria-controls': menuId, 'aria-expanded': open }
    : undefined
  const closeCommand = native
    ? { commandfor: menuId, command: 'close', autoFocus: true, onClick: dismissNative }
    : undefined
  const close = (
    <IconButton
      {...closeCommand}
      ref={closeButton}
      size="sm"
      aria-label="사이트 메뉴 닫기"
      icon={<CloseIcon className="size-icon-sm" />}
    />
  )
  const menu = (
    <div className="site-sidebar-inner">
      <header className="site-sidebar-header">
        <Brand onClick={selectFromDrawer} />
        {native ? close : <Drawer.Close render={close} />}
      </header>
      <Navigation more={mobileMore} current={current} grade={grade} onClick={selectFromDrawer} />
    </div>
  )

  return (
    <>
      <SiteAccountBar>
        <div className="site-brand-group">
          <Brand openInNewTab={openBrandInNewTab} />
          {showSearch && <CharacterSearchBox size="header" openInNewTab={isMultisearch} />}
        </div>
      </SiteAccountBar>

      <header className="site-mobile-header">
        <div className="site-brand-group">
          <Drawer.Root open={!native && open} onOpenChange={changeOpen}>
            <Drawer.Trigger
              {...openCommand}
              ref={menuButton}
              render={
                <IconButton
                  size="sm"
                  aria-label="사이트 메뉴 열기"
                  icon={<span className="site-menu-icon" />}
                />
              }
            />
            <Drawer.Popup
              render={<div className="site-drawer" />}
              aria-label="사이트 메뉴"
              initialFocus={closeButton}
              finalFocus={returnFocus}
            >
              {menu}
            </Drawer.Popup>
          </Drawer.Root>
          <Brand openInNewTab={openBrandInNewTab} />
        </div>
        <SiteAccount />
      </header>

      <aside className="site-sidebar">
        <div className="site-sidebar-inner">
          <Navigation more={desktopMore} current={current} grade={grade} />
        </div>
      </aside>

      {native && (
        <dialog
          ref={adoptMenu}
          id={menuId}
          className="site-drawer drawer-panel"
          aria-label="사이트 메뉴"
          closedby="any"
          suppressHydrationWarning
          data-ending-style={nativeMenu && !open ? '' : undefined}
          onCancel={dismissNative}
          onClick={dismissFromBackdrop}
        >
          {menu}
        </dialog>
      )}
    </>
  )
}
