import { PRODUCT_NAME } from '@dfragon/lib'
import { ChevronDownIcon, CloseIcon, IconButton, SearchIcon, ViewfinderIcon } from '@dfragon/ui'
import {
  Link,
  type LinkProps,
  useLinkProps,
  useLocation,
  useMatch,
  useRouterState
} from '@tanstack/react-router'
import {
  type MouseEvent,
  type RefObject,
  type SyntheticEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState
} from 'react'
import { type BlogPostSummary, publishedBlogPosts } from '#entities/blog'
import { useTodayGrade } from '#widgets/global-bar/api/useTodayGrade'
import { TodayGrade } from './TodayGrade'

type MenuItem = {
  label: string
  to: NonNullable<LinkProps['to']>
  currentOn?: RegExp
  Icon?: typeof SearchIcon
}

type MenuGroup = {
  label: string
  items: readonly MenuItem[]
}

const MOBILE_QUERY = '(width < 640px)'
const ADVENTURE_PATH = /^\/adventures(?:\/|$)/
const CHARACTER_DETAIL_PATH = /^\/c\/[^/]+\/[^/]+\/?$/
const CHARACTER_SIMULATOR_PATH = /^\/c\/[^/]+\/[^/]+\/simulator\/?$/
const HOME: MenuItem = { label: '홈', to: '/' }
const BLOG: MenuItem = { label: '블로그', to: '/blog' }

const MENU_GROUPS: readonly MenuGroup[] = [
  {
    label: '캐릭터',
    items: [
      { label: '캐릭터 검색', to: '/search', currentOn: CHARACTER_DETAIL_PATH, Icon: SearchIcon },
      { label: '조건 검색', to: '/find' },
      { label: '모험단', to: '/adventures', currentOn: ADVENTURE_PATH },
      { label: '멀티서치', to: '/lab/multisearch', Icon: ViewfinderIcon }
    ]
  },
  {
    label: '장비',
    items: [
      { label: '장비 시뮬레이터', to: '/simulator', currentOn: CHARACTER_SIMULATOR_PATH },
      { label: '마법부여', to: '/lab/enchants' },
      { label: '마부 현황', to: '/lab/auction-orbs' },
      { label: '숨은 에소찾기', to: '/lab/epic-souls' },
      { label: '소울 결정 가격', to: '/soul-prices' }
    ]
  },
  { label: '통계', items: [{ label: '명성 통계', to: '/stats' }] }
]

function currentItem(pathname: string): MenuItem | undefined {
  const path = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname

  if (path === '/') {
    return HOME
  }

  if (path === BLOG.to) {
    return BLOG
  }

  return MENU_GROUPS.flatMap((group) => group.items).find(({ to, currentOn }) => {
    return to === path || currentOn?.test(path) === true
  })
}

function mobilePageLabel(
  pathname: string,
  current: MenuItem | undefined,
  title: string | undefined
) {
  if (CHARACTER_DETAIL_PATH.test(pathname)) {
    return '캐릭터 상세'
  }

  if (current !== undefined) {
    return current.label
  }

  if (!title || title === PRODUCT_NAME) {
    return '없는 주소입니다.'
  }

  return title.replace(` - ${PRODUCT_NAME}`, '')
}

function Brand({ onClick }: { onClick?: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <Link
      to="/"
      activeOptions={{ exact: true, includeSearch: false }}
      aria-label={`${PRODUCT_NAME} 첫 화면`}
      className="site-brand focus-ring"
      onClick={onClick}
    >
      {PRODUCT_NAME}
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
      {Icon !== undefined && <Icon aria-hidden="true" className="site-nav-icon" />}
      {item.label}
    </a>
  )
}

function NavigationGroup({
  group,
  current,
  pathname,
  onClick
}: {
  group: MenuGroup
  current: MenuItem | undefined
  pathname: string
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const active = current !== undefined && group.items.includes(current)

  useEffect(() => {
    if (active && details.current !== null) {
      details.current.open = true
    }
  }, [active, pathname])

  return (
    <details className="site-nav-group" ref={details} open>
      <summary className="focus-ring-inset" data-current={active || undefined}>
        <ChevronDownIcon aria-hidden="true" className="site-nav-chevron" />
        {group.label}
      </summary>
      <ul>
        {group.items.map((item) => (
          <li key={item.label}>
            <NavigationLink item={item} current={current === item} onClick={onClick} />
          </li>
        ))}
      </ul>
    </details>
  )
}

function Navigation({
  blogPosts,
  pathname,
  current,
  onClick
}: {
  blogPosts: readonly BlogPostSummary[]
  pathname: string
  current: MenuItem | undefined
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <nav className="site-nav" aria-label="사이트 메뉴">
      <NavigationLink item={HOME} current={current === HOME} onClick={onClick} />
      {MENU_GROUPS.map((group) => (
        <NavigationGroup
          key={group.label}
          group={group}
          current={current}
          pathname={pathname}
          onClick={onClick}
        />
      ))}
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
  const current = currentItem(pathname)
  const title = useRouterState({
    select: ({ matches }) =>
      matches.flatMap(({ meta }) => meta ?? []).findLast((meta) => meta?.title)?.title
  })

  const blogSlug = useMatch({
    from: '/blog/$slug',
    shouldThrow: false,
    select: ({ params }) => params.slug
  })

  const articleTitle = blogPosts.find(({ slug }) => slug === blogSlug)?.title
  const pageLabel = articleTitle ?? mobilePageLabel(pathname, current, title)
  const drawerId = useId()
  const drawer = useRef<HTMLDialogElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const openedAt = useRef(href)
  const [open, setOpen] = useState(false)

  function openDrawer(): void {
    const dialog = drawer.current

    if (dialog === null || dialog.open) {
      return
    }

    openedAt.current = href
    dialog.showModal()
    closeButton.current?.focus({ preventScroll: true })
    setOpen(true)
  }

  function closeDrawer(focus: 'trigger' | 'main'): void {
    drawer.current?.close()
    setOpen(false)
    const target = focus === 'main' ? main.current : menuButton.current
    target?.focus({ preventScroll: true })
  }

  const focusMainAfterClose = useEffectEvent(() => closeDrawer('main'))
  useEffect(() => {
    if (open && openedAt.current !== href) {
      focusMainAfterClose()
    }
  }, [open, href])

  useEffect(() => {
    if (!open) {
      return
    }

    const mobile = window.matchMedia(MOBILE_QUERY)
    function onWidthChange(event: MediaQueryListEvent): void {
      if (!event.matches) {
        focusMainAfterClose()
      }
    }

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
      closeDrawer('trigger')
    }
  }

  function dismissDrawer(): void {
    closeDrawer('trigger')
  }

  function cancelDrawer(event: SyntheticEvent<HTMLDialogElement>): void {
    event.preventDefault()
    dismissDrawer()
  }

  function dismissFromBackdrop(event: MouseEvent<HTMLDialogElement>): void {
    if (event.target === event.currentTarget) {
      dismissDrawer()
    }
  }

  return (
    <>
      <header className="site-mobile-header">
        <div className="site-brand-group">
          <IconButton
            ref={menuButton}
            type="button"
            size="sm"
            aria-label="사이트 메뉴 열기"
            aria-haspopup="dialog"
            aria-controls={drawerId}
            aria-expanded={open}
            icon={<span className="site-menu-icon" />}
            onClick={openDrawer}
          />
          <Brand />
        </div>
        <div className="site-brand-group">
          <span>{pageLabel}</span>
          <TodayGrade grade={grade} />
        </div>
      </header>

      <aside className="site-sidebar">
        <div className="site-sidebar-inner">
          <header className="site-sidebar-header">
            <Brand />
            <TodayGrade grade={grade} />
          </header>
          <Navigation blogPosts={blogPosts} pathname={pathname} current={current} />
        </div>
      </aside>

      <dialog
        id={drawerId}
        ref={drawer}
        className="site-drawer"
        aria-label="사이트 메뉴"
        onCancel={cancelDrawer}
        onClick={dismissFromBackdrop}
      >
        <div className="site-sidebar-inner">
          <header className="site-sidebar-header">
            <Brand onClick={selectFromDrawer} />
            <div className="site-brand-group">
              <TodayGrade grade={grade} />
              <IconButton
                ref={closeButton}
                size="sm"
                type="button"
                aria-label="사이트 메뉴 닫기"
                icon={<CloseIcon className="size-icon-sm" />}
                onClick={dismissDrawer}
              />
            </div>
          </header>
          <Navigation
            blogPosts={blogPosts}
            pathname={pathname}
            current={current}
            onClick={selectFromDrawer}
          />
        </div>
      </dialog>
    </>
  )
}
