import type { ReactNode } from 'react'

export function BoardFrame({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="sm:overflow-x-auto">
      <div className="flex flex-col sm:min-w-[1078px]">{children}</div>
    </div>
  )
}
