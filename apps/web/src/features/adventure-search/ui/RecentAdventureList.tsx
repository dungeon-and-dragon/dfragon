import { CloseIcon, Popover } from '@dfragon/ui'
import { type KeyboardEvent, type RefObject, useId } from 'react'
import { moveItemFocus } from '#shared/ui/move-item-focus'
import { useRecentAdventureStore } from '#features/adventure-search/model/useRecentAdventureStore'

export function RecentAdventureList({
  open,
  size = 'large',
  anchor,
  input,
  popup,
  onClose,
  onPick
}: {
  open: boolean
  size?: 'medium' | 'large'
  anchor: RefObject<HTMLElement | null>
  input: RefObject<HTMLInputElement | null>
  popup: RefObject<HTMLDivElement | null>
  onClose: () => void
  onPick: (name: string) => void
}): React.JSX.Element {
  const titleId = useId()
  const large = size === 'large'
  const names = useRecentAdventureStore((state) => state.recentAdventures)
  const removeRecentAdventure = useRecentAdventureStore((state) => state.removeRecentAdventure)

  function handleOpenChange(next: boolean): void {
    if (!next) {
      onClose()
    }
  }

  function handleListKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (event.key === 'Escape') {
      input.current?.focus()

      return
    }
    moveItemFocus(event, '[data-search-history-item]')
  }

  function pick(name: string): void {
    input.current?.focus()
    onClose()
    onPick(name)
  }

  function remove(name: string): void {
    input.current?.focus()
    removeRecentAdventure(name)
  }

  return (
    <Popover.Root open={open && (large || names.length > 0)} onOpenChange={handleOpenChange}>
      <Popover.Popup
        anchor={anchor}
        align={large ? 'start' : 'end'}
        sideOffset={6}
        ref={popup}
        aria-labelledby={titleId}
        initialFocus={input}
        finalFocus={false}
        onKeyDown={handleListKeyDown}
      >
        <section
          className={
            large
              ? 'w-[calc(var(--anchor-width)-2px)]'
              : 'w-[min(264px,calc(var(--available-width)-2px))]'
          }
        >
          <h3 id={titleId} className="m-0 flex h-8 items-center border-b border-line px-4 label">
            최근 본 모험단
          </h3>
          {names.length === 0 ? (
            <p className="m-0 flex h-12 items-center px-4 text-sm">최근 본 모험단이 없습니다.</p>
          ) : (
            <ul className="m-0 max-h-[calc(min(5*var(--spacing-12)+4px,var(--available-height)-var(--spacing-8)-2px))] list-none overflow-y-auto p-0">
              {names.map((name) => (
                <RecentAdventureItem key={name} name={name} onPick={pick} onRemove={remove} />
              ))}
            </ul>
          )}
        </section>
      </Popover.Popup>
    </Popover.Root>
  )
}

function RecentAdventureItem({
  name,
  onPick,
  onRemove
}: {
  name: string
  onPick: (name: string) => void
  onRemove: (name: string) => void
}): React.JSX.Element {
  function pick(): void {
    onPick(name)
  }

  function remove(): void {
    onRemove(name)
  }

  return (
    <li className="flex items-center gap-2 border-b border-line pr-4 last:border-b-0 transition-colors hover:bg-inset">
      <button
        type="button"
        data-search-history-item=""
        onClick={pick}
        className="box-border h-12 min-w-0 grow cursor-pointer truncate pl-4 text-left text-sm font-semibold text-fg focus-ring-inset focus-visible:bg-inset"
      >
        {name}
      </button>
      <button
        type="button"
        aria-label={`${name} 최근 목록에서 지우기`}
        onClick={remove}
        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control text-fg-muted transition-colors focus-ring-inset hover:bg-control-hover hover:text-fg"
      >
        <CloseIcon className="size-icon-sm" />
      </button>
    </li>
  )
}
