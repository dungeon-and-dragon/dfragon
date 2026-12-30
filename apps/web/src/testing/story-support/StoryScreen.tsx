import type { ReactNode } from 'react'

export function StoryScreen({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="site-content has-[.site-viewport-fill]:box-border has-[.site-viewport-fill]:min-h-dvh">
      <div className="site-main has-[.site-viewport-fill]:grid has-[.site-viewport-fill]:self-stretch">
        <div className="relative flex flex-col max-md:overflow-x-auto">{children}</div>
      </div>
    </div>
  )
}
