import { PRODUCT_NAME } from '@dfragon/lib'
import {
  AdventureIcon,
  PlusIcon,
  BlogIcon,
  ChevronDownIcon,
  CloseIcon,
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
import {
  Link,
  type LinkProps,
  useLinkProps,
  useLocation,
  useMatch,
  useRouterState
} from '@tanstack/react-router'
import { type MouseEvent, type RefObject, useEffect, useId, useRef, useState } from 'react'
import { type BlogPostSummary, publishedBlogPosts } from '#entities/blog'
import { useTodayGrade } from '#widgets/global-bar/api/useTodayGrade'
import { SiteAccount, SiteAccountBar } from './SiteAccount'
import { SitePathTrail } from './SitePathTrail'
import { TodayGrade } from './TodayGrade'

type MenuItem = {
  label: string
  to: NonNullable<LinkProps['to']>
  currentOn?: RegExp
  Icon: typeof SearchIcon
  showMobileTitle?: boolean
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
const HOME: MenuItem = { label: '홈', to: '/', Icon: HomeIcon }
const DUNGEON_LIFE: MenuItem = {
  label: '던전앤라이프',
  to: '/dungeon-life',
  Icon: HomeIcon,
  showMobileTitle: true
}
const ARCHIVE: MenuItem = { label: '아카이브', to: '/archive', Icon: PinIcon }
const BLOG: MenuItem = { label: '블로그', to: '/blog', Icon: BlogIcon }

const MENU_GROUPS: readonly MenuGroup[] = [
  {
    label: '캐릭터',
    items: [
      { label: '검색', to: '/search', currentOn: CHARACTER_DETAIL_PATH, Icon: SearchIcon },
      { label: '조건 검색', to: '/find', Icon: FilterIcon },
      {
        label: '내 모험단',
        to: '/adventures',
        currentOn: ADVENTURE_PATH,
        Icon: AdventureIcon,
        children: [
          { label: '숨은 에소찾기', to: '/lab/epic-souls', Icon: EpicSoulIcon },
          { label: '마부 현황', to: '/lab/auction-orbs', Icon: EnchantStatusIcon },
          { label: '활동 기록', to: '/lab/activity', Icon: MonitorIcon, showMobileTitle: true }
        ]
      },
      { label: '멀티서치', to: '/lab/multisearch', Icon: ViewfinderIcon }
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
      { label: '전문직업 계산기', to: '/professions', Icon: PlusIcon }
    ]
  }
]

function groupLinks(group: MenuGroup): MenuItem[] {
  return group.items.flatMap((item) => [item, ...(item.children ?? [])])
}

function currentItem(pathname: string): MenuItem | undefined {
  const path = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname

  if (path === '/') {
    return HOME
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

function mobilePageLabel(
  pathname: string,
  current: MenuItem | undefined,
  title: string | undefined
) {
  if (CHARACTER_DETAIL_PATH.test(pathname)) {
    return '캐릭터 상세'
  }

  const hasPageTitle = title && title !== PRODUCT_NAME

  if (current !== undefined && (current !== ARCHIVE || !hasPageTitle)) {
    return current.label
  }

  if (!hasPageTitle) {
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
      <img src="/icons/dfragon-192.png" alt="" width={24} height={24} className="site-brand-icon" />
      <span>{PRODUCT_NAME}</span>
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
  const active = current !== undefined && groupLinks(group).includes(current)

  useEffect(() => {
    if (active && details.current !== null) {
      details.current.open = true
    }
  }, [active, pathname])

  return (
    <details className="site-nav-group" ref={details} open>
      <summary className="focus-ring-inset">
        <ChevronDownIcon aria-hidden="true" className="site-nav-chevron" />
        {group.label}
      </summary>
      <ul>
        {group.items.map((item) => (
          <li key={item.label}>
            <NavigationLink item={item} current={current === item} onClick={onClick} />
            {item.children && (
              <ul>
                {item.children.map((child) => (
                  <li key={child.label}>
                    <NavigationLink item={child} current={current === child} onClick={onClick} />
                  </li>
                ))}
              </ul>
            )}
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
      <NavigationLink item={DUNGEON_LIFE} current={current === DUNGEON_LIFE} onClick={onClick} />
      <NavigationLink item={ARCHIVE} current={current === ARCHIVE} onClick={onClick} />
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

function setDrawerAutofocus(button: HTMLButtonElement | null): void {
  // React는 클라이언트 렌더에서 autofocus 속성을 설정하지 않는다.
  button?.setAttribute('autofocus', '')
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
  const openedAt = useRef(href)
  const [open, setOpen] = useState(false)
  const openCommand = { commandfor: drawerId, command: 'show-modal' }
  const closeCommand = { commandfor: drawerId, command: 'close' }

  function openDrawer(event: MouseEvent<HTMLButtonElement>): void {
    const dialog = drawer.current

    if (dialog === null || dialog.open) {
      return
    }

    openedAt.current = href

    if (event.currentTarget.commandForElement !== dialog) {
      dialog.showModal()
      setOpen(dialog.open)
    }
  }

  function dismissDrawer(event: MouseEvent<HTMLButtonElement>): void {
    if (event.currentTarget.commandForElement !== drawer.current) {
      drawer.current?.close()
    }
  }

  function syncClosedDrawer(): void {
    if (drawer.current?.open) {
      return
    }

    setOpen(false)
    const mobile = window.matchMedia(MOBILE_QUERY).matches
    const target = openedAt.current === href && mobile ? menuButton.current : main.current
    target?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const dialog = drawer.current

    if (dialog === null) {
      return
    }

    const syncOpenDrawer = (): void => {
      setOpen(dialog.open)
    }

    // React는 SSR로 렌더한 dialog를 hydration할 때 toggle 리스너를 연결하지 않는다.
    dialog.addEventListener('toggle', syncOpenDrawer)
    syncOpenDrawer()

    return () => dialog.removeEventListener('toggle', syncOpenDrawer)
  }, [])

  useEffect(() => {
    if (drawer.current?.open && openedAt.current !== href) {
      drawer.current.close()
    }
  }, [href])

  useEffect(() => {
    if (!open) {
      return
    }

    const mobile = window.matchMedia(MOBILE_QUERY)
    function onWidthChange(): void {
      if (!mobile.matches) {
        drawer.current?.close()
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
      drawer.current?.close()
    }
  }

  function dismissFromBackdrop(event: MouseEvent<HTMLDialogElement>): void {
    const dialog = event.currentTarget

    if (dialog.closedBy === 'any' || event.target !== dialog) {
      return
    }

    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    const { clientX, clientY } = event

    if (clientX < left || clientX >= right || clientY < top || clientY >= bottom) {
      dialog.close()
    }
  }

  return (
    <>
      <SiteAccountBar pageLabel={current?.label}>
        <div className="site-brand-group">
          <Brand />
          <TodayGrade grade={grade} />
        </div>
      </SiteAccountBar>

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
            {...openCommand}
            icon={<span className="site-menu-icon" />}
            onClick={openDrawer}
          />
          <Brand />
        </div>
        <div className="site-brand-group" data-show-trail={current?.showMobileTitle || undefined}>
          <SitePathTrail segments={[pageLabel]} />
          <TodayGrade grade={grade} />
          <SiteAccount compact />
        </div>
      </header>

      <aside className="site-sidebar">
        <div className="site-sidebar-inner">
          <Navigation blogPosts={blogPosts} pathname={pathname} current={current} />
        </div>
      </aside>

      <dialog
        id={drawerId}
        ref={drawer}
        className="site-drawer"
        aria-label="사이트 메뉴"
        closedby="any"
        onClose={syncClosedDrawer}
        onClick={dismissFromBackdrop}
      >
        <div className="site-sidebar-inner">
          <header className="site-sidebar-header">
            <Brand onClick={selectFromDrawer} />
            <div className="site-brand-group">
              <TodayGrade grade={grade} />
              <IconButton
                autoFocus
                ref={setDrawerAutofocus}
                {...closeCommand}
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
