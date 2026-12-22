import { type ReactNode, useRef } from 'react'
import type { BlogPostSummary } from '#entities/blog'
import { SiteNavigation } from '#widgets/global-bar'
import { SiteFooter } from '#widgets/site-footer'

export function SiteFrame({
  children,
  blogPosts,
  footerDetails
}: {
  children: ReactNode
  blogPosts?: readonly BlogPostSummary[]
  footerDetails?: ReactNode
}) {
  const main = useRef<HTMLElement>(null)

  return (
    <div className="site-frame">
      <div className="site-workspace">
        <SiteNavigation main={main} blogPosts={blogPosts} />
        <div className="site-content">
          <main className="site-main page screen bg-canvas" ref={main} tabIndex={-1}>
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
