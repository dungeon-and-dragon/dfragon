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

  function focusMain(): void {
    main.current?.focus({ preventScroll: true })
  }

  return (
    <div className="site-frame">
      <div className="site-workspace">
        <SiteNavigation main={main} blogPosts={blogPosts} />
        <div className="site-content">
          <main className="site-main" ref={main} tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
      <SiteFooter onBackToTop={focusMain}>{footerDetails}</SiteFooter>
    </div>
  )
}
