import type { ReactNode } from 'react'
import { BoardHeaderSlot } from './BoardHeaderSlot'
import { SearchModeTabs } from './SearchModeTabs'

export function GameBar({ trailing }: { trailing?: ReactNode }): React.JSX.Element {
  return (
    <div className="box-border shrink-0 items-center border-b border-line text-fg max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:grid-rows-[var(--height-control-md)_auto] sm:flex sm:h-[40px] sm:gap-3 sm:pr-3 sm:pl-0">
      <SearchModeTabs />
      <span aria-hidden="true" className="divider-v max-sm:hidden" />
      <div className="max-sm:contents sm:flex sm:min-w-0 sm:grow sm:items-center sm:gap-2">
        <BoardHeaderSlot />
        {trailing}
      </div>
    </div>
  )
}
