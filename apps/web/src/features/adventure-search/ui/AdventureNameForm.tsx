import { CloseIcon, SearchIcon } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import { isSearchableAdventureName, MAX_ADVENTURE_NAME_LENGTH } from '#entities/adventure-guild'
import { useSearchHistoryPopup } from '#shared/ui/useSearchHistoryPopup'
import { RecentAdventureList } from './RecentAdventureList'

const iconButton =
  'inline-flex h-full shrink-0 cursor-pointer items-center justify-center text-fg-muted focus-ring-inset transition-colors hover:text-fg'

export function AdventureNameForm({
  initialName,
  onAdventureOpen,
  className = ''
}: {
  initialName: string
  className?: string
  onAdventureOpen: (adventureName: string) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(initialName)
  const boxRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const recent = useSearchHistoryPopup(inputRef, popupRef)

  function handleDraftChange(event: ChangeEvent<HTMLInputElement>): void {
    setDraft(event.target.value)
  }

  function clearName(): void {
    setDraft('')
    recent.focusAndOpen()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const next = draft.trim()
    if (isSearchableAdventureName(next)) {
      onAdventureOpen(next)
    }
  }

  function pickRecent(name: string): void {
    setDraft(name)
    onAdventureOpen(name)
  }

  return (
    <form
      ref={boxRef}
      role="search"
      aria-label="모험단 검색"
      onSubmit={handleSubmit}
      className={`field-box m-0 box-border h-control-lg w-[640px] max-w-full shrink-0 px-0 ${className}`}
    >
      <input
        ref={inputRef}
        type="search"
        aria-label="모험단 이름"
        placeholder="모험단 이름"
        maxLength={MAX_ADVENTURE_NAME_LENGTH}
        autoComplete="off"
        spellCheck={false}
        value={draft}
        onChange={handleDraftChange}
        onFocus={recent.onInputFocus}
        onKeyDown={recent.onInputKeyDown}
        className="field-input px-3 text-base [&::-webkit-search-cancel-button]:hidden"
      />
      {draft !== '' && (
        <button
          type="button"
          aria-label="검색어 지우기"
          onClick={clearName}
          className={`${iconButton} w-8`}
        >
          <CloseIcon className="size-icon-sm" />
        </button>
      )}
      <button type="submit" aria-label="검색" className={`${iconButton} w-12`}>
        <SearchIcon className="size-icon-md" />
      </button>
      <RecentAdventureList
        open={recent.open && draft === ''}
        anchor={boxRef}
        input={inputRef}
        popup={popupRef}
        onClose={recent.close}
        onPick={pickRecent}
      />
    </form>
  )
}
