import { type ReactNode, useRef } from 'react'
import type { BlogPostSummary } from '#entities/blog'
import { SiteAccountBar, SiteNavigation } from '#widgets/global-bar'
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
          <div className="site-panels min-w-0 w-full">
            <SiteAccountBar />
            <main className="site-main" ref={main} tabIndex={-1}>
              {children}
            </main>
          </div>
        </div>
      </div>
      <div className="site-footer">
        <SiteFooter />
        {footerDetails}
      </div>
    </div>
  )
}
