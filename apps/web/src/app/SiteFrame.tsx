import { type ReactNode, useRef } from 'react'
import type { BlogPostSummary } from '#entities/blog'
import { SiteNavigation } from '#widgets/global-bar'
import { SiteFooter } from '#widgets/site-footer'

export function SiteFrame({
  children,
  standalone = false,
  blogPosts,
  footerDetails
}: {
  children: ReactNode
  standalone?: boolean
  blogPosts?: readonly BlogPostSummary[]
  footerDetails?: ReactNode
}) {
  const main = useRef<HTMLElement>(null)

  return (
    <div className="site-frame">
      <div
        className="site-workspace"
        style={standalone ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}
      >
        {!standalone && <SiteNavigation main={main} blogPosts={blogPosts} />}
        <div className="site-content">
          <main className="site-main" ref={main} tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
      <div className="site-footer">
        <SiteFooter />
        {footerDetails}
      </div>
    </div>
  )
}
