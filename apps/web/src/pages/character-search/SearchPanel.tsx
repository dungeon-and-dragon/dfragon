import type { ReactNode } from 'react'
import { StateMessage } from '#shared/ui/StateMessage'

export function SearchPanel({
  children,
  emptyTitle
}: {
  children: ReactNode
  emptyTitle?: string | undefined
}): React.JSX.Element {
  return (
    <div className="site-tray">
      <div className="site-panel">
        <div className="flex flex-col items-center">{children}</div>
        {emptyTitle !== undefined && (
          <div className="mt-4 border-t border-line">
            <StateMessage kind="empty">{emptyTitle}</StateMessage>
          </div>
        )}
      </div>
    </div>
  )
}
