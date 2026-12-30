import type { ReactNode } from 'react'

export function BoardFrame({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="has-[.multisearch-empty-stage]:grid has-[.multisearch-empty-stage]:min-h-min sm:overflow-x-auto">
      <div className="flex flex-col sm:min-w-[1078px]">{children}</div>
    </div>
  )
}
