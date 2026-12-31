import { PRODUCT_NAME } from '@dfragon/lib'
import { CloseIcon, Drawer, ExternalLinkIcon, IconButton, ListIcon } from '@dfragon/ui'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { OPS_PAGES, type OpsPageId } from '#ops-app/pages'

const MOBILE_QUERY = '(width < 768px)'

const TOOL_LINKS = [
  { label: 'Grafana', href: '/grafana/' },
  { label: 'Semaphore', href: '/semaphore/' },
  {
    label: 'Clarity 녹화',
    href: 'https://clarity.microsoft.com/projects/view/10108tcjelp/impressions'
  },
  {
    label: 'Clarity 히트맵',
    href: 'https://clarity.microsoft.com/projects/view/10108tcjelp/heatmaps'
  },
  { label: 'PostHog 방문 통계', href: 'https://us.posthog.com/project/856510/web' }
] as const

function Brand(): React.JSX.Element {
  return (
    <a href="/" className="ops-brand focus-ring">
      {PRODUCT_NAME}
    </a>
  )
}

function Navigation({ page }: { page: OpsPageId }): React.JSX.Element {
  return (
    <>
      <nav aria-label="운영 화면" className="ops-nav">
        {OPS_PAGES.map(({ id, label, path }) => (
          <a
            key={id}
            href={path}
            aria-current={id === page ? 'page' : undefined}
            className="ops-nav-link focus-ring-inset"
          >
            {label}
          </a>
        ))}
      </nav>
      <nav aria-label="운영 도구" className="ops-nav ops-tool-nav">
        {TOOL_LINKS.map(({ label, href }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="ops-nav-link focus-ring-inset"
          >
            {label}
            <ExternalLinkIcon aria-hidden="true" className="size-icon-sm text-fg-subtle" />
          </a>
        ))}
      </nav>
    </>
  )
}

export function OpsSidebar({ page }: { page: OpsPageId }): React.JSX.Element {
  return (
    <aside className="ops-sidebar">
      <div className="ops-sidebar-inner">
        <header className="ops-sidebar-header">
          <Brand />
        </header>
        <Navigation page={page} />
      </div>
    </aside>
  )
}

export function OpsMobileMenu({ page }: { page: OpsPageId }): React.JSX.Element {
  const closeButton = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  function closeOnLink(event: MouseEvent<HTMLElement>): void {
    if (event.target instanceof Element && event.target.closest('a')) {
      setOpen(false)
    }
  }

  function returnFocus() {
    if (window.matchMedia(MOBILE_QUERY).matches) {
      return true
    }

    return document.querySelector<HTMLElement>('.ops-sidebar [aria-current="page"]')
  }

  useEffect(() => {
    if (!open) {
      return
    }

    const mobile = window.matchMedia(MOBILE_QUERY)
    function closeOnDesktop(): void {
      if (!mobile.matches) {
        setOpen(false)
      }
    }

    closeOnDesktop()
    mobile.addEventListener('change', closeOnDesktop)

    return () => mobile.removeEventListener('change', closeOnDesktop)
  }, [open])

  return (
    <div className="ops-mobile-menu">
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Trigger
          render={
            <IconButton
              size="sm"
              aria-label="운영 메뉴 열기"
              icon={<ListIcon className="size-icon-sm" />}
            />
          }
        />
        <Drawer.Popup
          render={<div className="ops-drawer font-sans text-sm" />}
          aria-label="운영 메뉴"
          initialFocus={closeButton}
          finalFocus={returnFocus}
          onClick={closeOnLink}
        >
          <div className="ops-sidebar-inner">
            <header className="ops-sidebar-header">
              <Brand />
              <Drawer.Close
                render={
                  <IconButton
                    ref={closeButton}
                    size="sm"
                    aria-label="운영 메뉴 닫기"
                    icon={<CloseIcon className="size-icon-sm" />}
                  />
                }
              />
            </header>
            <Navigation page={page} />
          </div>
        </Drawer.Popup>
      </Drawer.Root>
      <Brand />
    </div>
  )
}
