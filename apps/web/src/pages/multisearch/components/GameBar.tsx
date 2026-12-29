import type { ReactNode } from 'react'
import { BoardHeaderSlot } from './BoardHeaderSlot'
import { SearchModeTabs } from './SearchModeTabs'

export function GameBar({ trailing }: { trailing?: ReactNode }): React.JSX.Element {
  return (
    <div className="box-border flex h-[40px] shrink-0 items-center gap-3 border-b border-line pr-4 pl-1 text-fg">
      <SearchModeTabs />
      <span aria-hidden="true" className="divider-v" />
      <div className="flex min-w-0 grow items-center gap-2">
        <BoardHeaderSlot />
        {trailing}
      </div>
    </div>
  )
}
