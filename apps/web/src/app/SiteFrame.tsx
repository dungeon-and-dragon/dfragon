import { type ReactNode, useEffect, useRef } from 'react'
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
  const frame = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = frame.current
    let restore = 0

    // Base UI가 ResizeObserver에서 탭 위치를 다시 잰 다음 프레임까지 전환을 끈다.
    function resize(): void {
      element?.setAttribute('data-resizing', '')
      cancelAnimationFrame(restore)
      restore = requestAnimationFrame(() => {
        restore = requestAnimationFrame(() => element?.removeAttribute('data-resizing'))
      })
    }

    window.addEventListener('resize', resize)

    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(restore)
      element?.removeAttribute('data-resizing')
    }
  }, [])

  return (
    <div ref={frame} className="site-frame">
      <div
        className="site-workspace has-[.site-viewport-fill]:min-h-dvh"
        style={standalone ? { gridTemplateColumns: 'minmax(0, 1fr)' } : undefined}
      >
        {!standalone && <SiteNavigation main={main} blogPosts={blogPosts} />}
        <div className="site-content">
          <main className="site-main" ref={main} tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
      <SiteFooter>{footerDetails}</SiteFooter>
    </div>
  )
}
