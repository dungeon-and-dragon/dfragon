import { PRODUCT_NAME } from '@dfragon/lib'
import {
  AdventureIcon,
  PlusIcon,
  BlogIcon,
  Collapsible,
  MotionChevron,
  CloseIcon,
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
import { type BlogPostSummary, publishedBlogPosts } from '#entities/blog'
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

type MenuGroup = {
  label: string
  items: readonly (MenuItem & { children?: readonly MenuItem[] })[]
}

const MOBILE_QUERY = '(width < 768px)'
const ADVENTURE_PATH = /^\/adventures(?:\/|$)/
const CHARACTER_DETAIL_PATH = /^\/c\/[^/]+\/[^/]+\/?$/
const CHARACTER_SIMULATOR_PATH = /^\/c\/[^/]+\/[^/]+\/simulator\/?$/
const CLEAR_PATH = /^\/clears(?:\/|$)/
const PROFESSIONS_PATH = /^\/professions(?:\/|$)/
const MULTISEARCH: MenuItem = { label: '멀티서치', to: '/lab/multisearch', Icon: ViewfinderIcon }
const NOTICES: MenuItem = { label: '공지사항', to: '/notices', Icon: HomeIcon }
const DUNGEON_LIFE: MenuItem = { label: '던전앤라이프', to: '/dungeon-life', Icon: HomeIcon }
const ARCHIVE: MenuItem = { label: '아카이브', to: '/archive', Icon: PinIcon }
const BLOG: MenuItem = { label: '블로그', to: '/blog', Icon: BlogIcon }

const MENU_GROUPS: readonly MenuGroup[] = [
  {
    label: '캐릭터',
    items: [
      { label: '검색', to: '/', currentOn: CHARACTER_DETAIL_PATH, Icon: SearchIcon },
      { label: '조건 검색', to: '/find', Icon: FilterIcon },
      {
        label: '내 모험단',
        to: '/adventures',
        currentOn: ADVENTURE_PATH,
        Icon: AdventureIcon,
        children: [
          { label: '숨은 에소찾기', to: '/lab/epic-souls', Icon: EpicSoulIcon },
          { label: '마부 현황', to: '/lab/auction-orbs', Icon: EnchantStatusIcon },
          { label: '활동 기록', to: '/lab/activity', Icon: MonitorIcon }
        ]
      },
      MULTISEARCH
    ]
  },
  {
    label: '장비',
    items: [
      {
        label: '장비 시뮬레이터',
        to: '/simulator',
        currentOn: CHARACTER_SIMULATOR_PATH,
        Icon: SimulatorIcon
      },
      { label: '마법부여', to: '/lab/enchants', Icon: EnchantIcon },
      { label: '소울 결정 가격', to: '/soul-prices', Icon: SoulPriceIcon },
      { label: '전문직업 계산기', to: '/professions', currentOn: PROFESSIONS_PATH, Icon: PlusIcon }
    ]
  }
]

function groupLinks(group: MenuGroup): MenuItem[] {
  return group.items.flatMap((item) => [item, ...(item.children ?? [])])
}

function currentItem(path: string): MenuItem | undefined {
  if (path === NOTICES.to || path.startsWith('/notices/')) {
    return NOTICES
  }

  if (path === DUNGEON_LIFE.to) {
    return DUNGEON_LIFE
  }

  if (
    path === ARCHIVE.to ||
    CLEAR_PATH.test(path) ||
    path === '/stats/jobs' ||
    path === '/stats/skills-before-after'
  ) {
    return ARCHIVE
  }

  if (path === BLOG.to) {
    return BLOG
  }

  return MENU_GROUPS.flatMap(groupLinks).find(({ to, currentOn }) => {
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

function MobileMultisearch({ current }: { current: boolean }) {
  const [noticeVisible, setNoticeVisible] = useState(false)

  function showNotice(): void {
    setNoticeVisible(true)
  }

  return (
    <>
      <button
        type="button"
        className="site-nav-item focus-ring-inset w-full cursor-pointer"
        aria-current={current ? 'page' : undefined}
        onClick={showNotice}
      >
        <MULTISEARCH.Icon aria-hidden="true" className="site-nav-icon" />
        {MULTISEARCH.label}
      </button>
      <span role="status" className="block px-1 text-xs text-fg-muted">
        {noticeVisible && '멀티서치는 PC에서만 이용할 수 있어요.'}
      </span>
    </>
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

function useNavigationGroups(pathname: string, current: MenuItem | undefined) {
  const [closed, setClosed] = useState<readonly MenuGroup[]>([])
  const [previousPath, setPreviousPath] = useState(pathname)

  if (previousPath !== pathname) {
    setPreviousPath(pathname)

    if (current !== undefined) {
      setClosed(closed.filter((group) => !groupLinks(group).includes(current)))
    }
  }

  function change(group: MenuGroup, open: boolean): void {
    if (open) {
      setClosed((groups) => groups.filter((item) => item !== group))
    } else {
      setClosed((groups) => [...groups, group])
    }
  }

  return { closed, change }
}

type NavigationGroups = ReturnType<typeof useNavigationGroups>

function NavigationGroup({
  group,
  current,
  groups,
  onDrawerSelect
}: {
  group: MenuGroup
  current: MenuItem | undefined
  groups: NavigationGroups
  onDrawerSelect?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const open = !groups.closed.includes(group)

  function changeOpen(next: boolean) {
    groups.change(group, next)
  }

  return (
    <Collapsible.Root className="site-nav-group" open={open} onOpenChange={changeOpen}>
      <Collapsible.Trigger className="site-nav-heading focus-ring-inset">
        <MotionChevron variant="tree" className="site-nav-chevron" />
        {group.label}
      </Collapsible.Trigger>
      <Collapsible.Panel keepMounted inert={!open}>
        <ul>
          {group.items.map((item) => (
            <li key={item.label}>
              {onDrawerSelect && item === MULTISEARCH ? (
                <MobileMultisearch current={current === item} />
              ) : (
                <NavigationLink item={item} current={current === item} onClick={onDrawerSelect} />
              )}
              {item.children && (
                <ul>
                  {item.children.map((child) => (
                    <li key={child.label}>
                      <NavigationLink
                        item={child}
                        current={current === child}
                        onClick={onDrawerSelect}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}

function Navigation({
  blogPosts,
  groups,
  current,
  grade,
  onClick
}: {
  blogPosts: readonly BlogPostSummary[]
  groups: NavigationGroups
  current: MenuItem | undefined
  grade: number | null
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <nav className="site-nav" aria-label="사이트 메뉴">
      {MENU_GROUPS.map((group) => (
        <NavigationGroup
          key={group.label}
          group={group}
          current={current}
          groups={groups}
          onDrawerSelect={onClick}
        />
      ))}
      <NavigationLink item={DUNGEON_LIFE} current={current === DUNGEON_LIFE} onClick={onClick} />
      <NavigationLink item={ARCHIVE} current={current === ARCHIVE} onClick={onClick} />
      <NavigationLink item={NOTICES} current={current === NOTICES} onClick={onClick} />
      <div className="site-nav-group">
        <NavigationLink item={BLOG} current={current === BLOG} onClick={onClick} />
        {blogPosts.length > 0 && (
          <ul>
            {blogPosts.map(({ slug, title }) => (
              <li key={slug}>
                <Link
                  to="/blog/$slug"
                  params={{ slug }}
                  activeOptions={{ exact: true, includeSearch: false }}
                  className="site-nav-item focus-ring-inset"
                  onClick={onClick}
                >
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-2 px-1 text-right">
        <TodayGrade grade={grade} />
      </div>
    </nav>
  )
}

export function SiteNavigation({
  main,
  blogPosts = publishedBlogPosts
}: {
  main: RefObject<HTMLElement | null>
  blogPosts?: readonly BlogPostSummary[]
}) {
  const grade = useTodayGrade()
  const { pathname, href } = useLocation()
  const path = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname
  const current = currentItem(path)
  const showSearch = path !== '/' && path !== '/simulator'
  const isMultisearch = isMultisearchPath(pathname)
  const isScreenSharing = useIsScreenSharing()
  const openBrandInNewTab = isMultisearch && isScreenSharing
  const desktopGroups = useNavigationGroups(pathname, current)
  const mobileGroups = useNavigationGroups(pathname, current)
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
      <Navigation
        blogPosts={blogPosts}
        groups={mobileGroups}
        current={current}
        grade={grade}
        onClick={selectFromDrawer}
      />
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
          <Navigation
            blogPosts={blogPosts}
            groups={desktopGroups}
            current={current}
            grade={grade}
          />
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
