import { Button, RefreshIcon } from '@dfragon/ui'
import type { ReactNode } from 'react'

export function BoardHeader({
  start,
  end,
  onClearAll
}: {
  start: ReactNode
  end: ReactNode
  onClearAll: () => void
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 grow items-center gap-4 max-sm:flex-wrap max-sm:gap-2 max-sm:px-3 max-sm:py-2">
      <div className="flex min-w-0 items-baseline gap-2 max-sm:grow max-sm:flex-wrap max-sm:gap-y-1">
        {start}
      </div>
      <Button size="sm" variant="ghost" onClick={onClearAll}>
        <RefreshIcon aria-hidden="true" className="size-icon-sm" />
        전체 비우기
      </Button>
      <div className="flex items-center gap-1 max-sm:w-full max-sm:flex-wrap max-sm:gap-2 sm:ml-auto sm:shrink-0 pointer-coarse:gap-2">
        {end}
      </div>
    </div>
  )
}
