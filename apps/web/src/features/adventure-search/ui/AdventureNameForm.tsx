import { CloseIcon, SearchIcon } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import { isSearchableAdventureName, MAX_ADVENTURE_NAME_LENGTH } from '#entities/adventure-guild'

const iconButton =
  'inline-flex h-full shrink-0 cursor-pointer items-center justify-center text-fg-muted focus-ring-inset hover:text-fg'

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
  const inputRef = useRef<HTMLInputElement>(null)

  function handleDraftChange(event: ChangeEvent<HTMLInputElement>): void {
    setDraft(event.target.value)
  }

  function clearName(): void {
    setDraft('')
    inputRef.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const next = draft.trim()
    if (isSearchableAdventureName(next)) {
      onAdventureOpen(next)
    }
  }

  return (
    <form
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
    </form>
  )
}
