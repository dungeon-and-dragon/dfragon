import { MonitorIcon } from '@dfragon/ui'
import { type MouseEvent, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { SitePathTrail } from '#widgets/global-bar'

function closeDrawer(event: MouseEvent<HTMLAnchorElement>): void {
  event.currentTarget.closest('dialog')?.close()
}

export function ActivityNavigation(): React.JSX.Element {
  const [entries, setEntries] = useState<HTMLLIElement[]>([])
  const [trails, setTrails] = useState<HTMLDivElement[]>([])

  useLayoutEffect(() => {
    const links = document.querySelectorAll('.site-nav a[href="/lab/auction-orbs"]')
    const items = Array.from(links, (link) => {
      const item = document.createElement('li')
      link.closest('li')?.after(item)

      return item
    })
    const controls = document.querySelectorAll(
      '.site-account-controls, .site-mobile-header .site-brand-group:last-child'
    )
    const headers = Array.from(controls, (control) => {
      const trail = document.createElement('div')
      trail.className = 'activity-record-trail'
      control.prepend(trail)

      return trail
    })
    setEntries(items)
    setTrails(headers)

    return () => {
      items.forEach((item) => item.remove())
      headers.forEach((header) => header.remove())
    }
  }, [])

  return (
    <>
      {entries.map((entry, index) =>
        createPortal(
          <a
            href="#activity-record"
            aria-current="page"
            className="site-nav-item focus-ring-inset"
            onClick={closeDrawer}
          >
            <MonitorIcon aria-hidden="true" className="site-nav-icon" />
            활동 기록
          </a>,
          entry,
          String(index)
        )
      )}
      {trails.map((trail, index) =>
        createPortal(<SitePathTrail segments={['활동 기록']} />, trail, String(index))
      )}
    </>
  )
}
