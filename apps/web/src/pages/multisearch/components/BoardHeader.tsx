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
    <div className="flex min-w-0 grow items-center gap-4">
      <div className="flex min-w-0 items-baseline gap-2">{start}</div>
      <Button size="sm" variant="ghost" onClick={onClearAll}>
        <RefreshIcon aria-hidden="true" className="size-icon-sm" />
        전체 비우기
      </Button>
      <div className="ml-auto flex shrink-0 items-center gap-1">{end}</div>
    </div>
  )
}
