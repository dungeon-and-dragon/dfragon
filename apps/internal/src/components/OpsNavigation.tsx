import { PRODUCT_NAME } from '@dfragon/lib'
import { CloseIcon, ExternalLinkIcon, IconButton } from '@dfragon/ui'
import { useEffect, useId, useRef, useState, type MouseEvent } from 'react'
import { OPS_PAGES, type OpsPageId } from '#ops-app/pages'

const MOBILE_QUERY = '(width < 768px)'

const TOOL_LINKS = [
  { label: 'Grafana', href: '/grafana/' },
  { label: 'Semaphore', href: '/semaphore/' }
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
  const drawerId = useId()
  const drawer = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  function openDrawer(): void {
    drawer.current?.showModal()
    setOpen(true)
  }

  function closeDrawer(): void {
    drawer.current?.close()
  }

  function syncClosedDrawer(): void {
    setOpen(false)
  }

  function dismissFromBackdrop(event: MouseEvent<HTMLDialogElement>): void {
    if (event.target === event.currentTarget) {
      closeDrawer()
    }
  }

  useEffect(() => {
    if (!open) {
      return
    }

    const mobile = window.matchMedia(MOBILE_QUERY)
    function closeOnDesktop(): void {
      if (!mobile.matches) {
        drawer.current?.close()
      }
    }

    closeOnDesktop()
    mobile.addEventListener('change', closeOnDesktop)

    return () => mobile.removeEventListener('change', closeOnDesktop)
  }, [open])

  return (
    <div className="ops-mobile-menu">
      <IconButton
        type="button"
        size="sm"
        aria-label="운영 메뉴 열기"
        aria-controls={drawerId}
        aria-expanded={open}
        aria-haspopup="dialog"
        icon={<span className="ops-menu-icon" />}
        onClick={openDrawer}
      />
      <Brand />
      <dialog
        id={drawerId}
        ref={drawer}
        aria-label="운영 메뉴"
        closedby="any"
        className="ops-drawer"
        onClose={syncClosedDrawer}
        onClick={dismissFromBackdrop}
      >
        <div className="ops-sidebar-inner">
          <header className="ops-sidebar-header">
            <Brand />
            <IconButton
              autoFocus
              type="button"
              size="sm"
              aria-label="운영 메뉴 닫기"
              icon={<CloseIcon className="size-icon-sm" />}
              onClick={closeDrawer}
            />
          </header>
          <Navigation page={page} />
        </div>
      </dialog>
    </div>
  )
}
