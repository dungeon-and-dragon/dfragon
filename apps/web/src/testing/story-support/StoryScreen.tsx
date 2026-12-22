import type { ReactNode } from 'react'

export function StoryScreen({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="site-content">
      <div className="site-main">
        <div className="relative flex flex-col max-md:overflow-x-auto">{children}</div>
      </div>
    </div>
  )
}
