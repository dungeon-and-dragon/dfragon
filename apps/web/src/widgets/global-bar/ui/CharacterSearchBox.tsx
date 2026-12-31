import { Select as BaseSelect } from '@base-ui/react/select'
import { MotionChevron, CloseIcon, SearchIcon, Select } from '@dfragon/ui'
import { useQueryClient } from '@tanstack/react-query'
import { type NavigateOptions, type RegisteredRouter, useRouter } from '@tanstack/react-router'
import {
  type ChangeEvent,
  type FormEvent,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import {
  type CharacterDisplay,
  type CharacterPage,
  type CharacterSearchQuery,
  isSearchableCharacterName
} from '#entities/character'
import {
  MAX_ADVENTURE_NAME_LENGTH,
  isSearchableAdventureName,
  publicAdventureByNameKey
} from '#entities/adventure-guild'
import { RecentAdventureList, useRecentAdventureStore } from '#features/adventure-search'
import {
  ADVENTURE_SEARCH_SCOPE,
  ALL_CHARACTER_SERVERS,
  characterSearchServerOptions,
  searchScopeOptions
} from '#shared/config/server-options'
import { useSearchHistoryPopup } from '#shared/ui/useSearchHistoryPopup'
import { RecentCharacterList } from './RecentCharacterList'

const SEARCH_PATHS = {
  detail: '/',
  simulator: '/simulator'
} as const satisfies Record<CharacterPage, string>
const MAX_CHARACTER_NAME_LENGTH = 12
const serverSearchOptions = searchScopeOptions.filter(
  (option) => option.id !== ADVENTURE_SEARCH_SCOPE
)

const iconButton =
  'inline-flex h-full shrink-0 cursor-pointer items-center justify-center text-fg-muted focus-ring-inset transition-colors hover:text-fg'
const largeControlClasses = {
  divider: 'h-6',
  input: 'px-3 text-base',
  clear: 'w-8',
  clearIcon: 'size-icon-sm',
  submit: 'w-12',
  icon: 'size-icon-md'
} as const
const SIZE_CLASSES = {
  medium: {
    box: 'h-control-sm w-[264px] max-md:w-auto max-md:min-w-0 max-md:flex-1',
    divider: 'h-4',
    input: 'px-2 text-sm',
    clear: 'w-6',
    clearIcon: 'size-icon-sm',
    submit: 'w-8',
    icon: 'size-icon-sm'
  },
  large: {
    ...largeControlClasses,
    box: 'h-control-lg w-[640px] max-w-full'
  },
  dialog: {
    ...largeControlClasses,
    box: 'h-control-md min-w-0 flex-1 max-w-[640px]'
  },
  header: {
    ...largeControlClasses,
    box: 'ms-3 h-[38px] w-[384px] max-w-full'
  }
} as const

export function CharacterSearchBox({
  size = 'medium',
  characterPage = 'detail',
  initialQuery,
  adventureDraft,
  openInNewTab = false,
  onCharacterSearch,
  onCharacterSelect,
  onQueryChange,
  searchInput,
  historyAnchor,
  hideEmptyHistorySections = false
}: {
  adventureDraft?: string | undefined
  size?: keyof typeof SIZE_CLASSES
  characterPage?: CharacterPage
  initialQuery?: CharacterSearchQuery | { adventureName: string } | undefined
  openInNewTab?: boolean
  onCharacterSearch?: (query: CharacterSearchQuery) => void
  onCharacterSelect?: (character: CharacterDisplay) => void
  onQueryChange?: () => void
  searchInput?: RefObject<HTMLInputElement | null>
  historyAnchor?: RefObject<HTMLElement | null>
  hideEmptyHistorySections?: boolean
}): React.JSX.Element {
  const sizeClasses = SIZE_CLASSES[size]
  const historySize = size === 'large' || size === 'dialog' ? 'large' : 'medium'
  const supportsAdventures = characterPage === 'detail' && !onCharacterSearch
  const serverOptions = onCharacterSearch ? serverSearchOptions : characterSearchServerOptions
  const scopeOptions = supportsAdventures ? searchScopeOptions : serverOptions
  const router = useRouter()
  const queryClient = useQueryClient()
  const initialAdventureName =
    initialQuery !== undefined && 'adventureName' in initialQuery
      ? initialQuery.adventureName
      : undefined
  const initialCharacter =
    initialQuery !== undefined && 'characterName' in initialQuery ? initialQuery : undefined
  const [scope, setScope] = useState(
    initialAdventureName !== undefined || adventureDraft !== undefined
      ? ADVENTURE_SEARCH_SCOPE
      : (initialCharacter?.serverId ?? ALL_CHARACTER_SERVERS)
  )
  const [name, setName] = useState(
    initialAdventureName ?? initialCharacter?.characterName ?? adventureDraft ?? ''
  )
  const [previousCharacter, setPreviousCharacter] = useState(initialCharacter)

  if (
    initialCharacter !== undefined &&
    (initialCharacter.characterName !== previousCharacter?.characterName ||
      initialCharacter.serverId !== previousCharacter?.serverId)
  ) {
    setPreviousCharacter(initialCharacter)
    setName(initialCharacter.characterName)
    setScope(initialCharacter.serverId)
  }

  const isAdventure = supportsAdventures && scope === ADVENTURE_SEARCH_SCOPE
  const inputLabel = isAdventure ? '모험단 이름' : '캐릭터 이름'
  const boxRef = useRef<HTMLFormElement>(null)
  const localInput = useRef<HTMLInputElement>(null)
  const inputRef = searchInput ?? localInput
  const popupRef = useRef<HTMLDivElement>(null)
  const recent = useSearchHistoryPopup(inputRef, popupRef)
  useLayoutEffect(() => {
    if (adventureDraft !== undefined) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [adventureDraft, inputRef])

  async function openSearch(
    options: NavigateOptions<RegisteredRouter, string, (typeof SEARCH_PATHS)[CharacterPage]>
  ): Promise<void> {
    if (openInNewTab) {
      const location = router.buildLocation(options)
      window.open(location.publicHref, '_blank', 'noopener,noreferrer')

      return
    }

    await router.navigate(options)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const searchName = name.trim()
    if (isAdventure) {
      if (!isSearchableAdventureName(searchName)) {
        return
      }

      await searchAdventure(searchName)

      return
    }

    if (isSearchableCharacterName(searchName)) {
      const search = { characterName: searchName, serverId: scope }
      if (onCharacterSearch) {
        recent.close()
        const active = document.activeElement
        if (active instanceof HTMLElement && event.currentTarget.contains(active)) {
          active.blur()
        }
        onCharacterSearch(search)

        return
      }
      await openSearch({ to: SEARCH_PATHS[characterPage], search })
    }
  }

  function handleNameChange(event: ChangeEvent<HTMLInputElement>): void {
    setName(event.target.value)
    if (onCharacterSelect) {
      recent.close()
    }

    onQueryChange?.()
  }

  async function searchAdventure(searchName: string): Promise<void> {
    setName(searchName)
    if (!openInNewTab && searchName === initialAdventureName) {
      const queryKey = publicAdventureByNameKey(searchName)
      const previousUpdateCount = queryClient.getQueryState(queryKey)?.dataUpdateCount
      await queryClient.invalidateQueries({ queryKey, exact: true })
      const result = queryClient.getQueryState(queryKey)
      if (result?.status === 'success' && result.dataUpdateCount !== previousUpdateCount) {
        useRecentAdventureStore.getState().addRecentAdventure(searchName)
      }
    } else {
      await openSearch({ to: SEARCH_PATHS.detail, search: { adventureName: searchName } })
    }
  }

  function clearName(): void {
    setName('')
    onQueryChange?.()
    recent.focusAndOpen()
  }

  function handleScopeChange(next: string | null): void {
    if (next != null) {
      setScope(next)
      onQueryChange?.()
      recent.close()
    }
  }

  function selectRecentCharacter(character: CharacterDisplay): void {
    setName(character.characterName)
    inputRef.current?.focus({ preventScroll: true })
    recent.close()
    onCharacterSelect?.(character)
  }

  function matchesScope(character: CharacterDisplay): boolean {
    return character.serverId === scope
  }

  return (
    <form
      ref={boxRef}
      role="search"
      aria-label={supportsAdventures ? '검색' : '캐릭터 검색'}
      onSubmit={handleSubmit}
      className={`field-box m-0 box-border shrink-0 px-0 ${sizeClasses.box}`}
    >
      <BaseSelect.Root
        value={scope}
        onValueChange={handleScopeChange}
        items={scopeOptions.map((option) => ({ value: option.id, label: option.label }))}
      >
        <BaseSelect.Trigger
          aria-label="검색 대상"
          data-filter-active={scope !== ALL_CHARACTER_SERVERS}
          className="inline-flex h-full shrink-0 cursor-pointer items-center gap-2 pr-2 pl-3 text-sm whitespace-nowrap text-fg-muted focus-ring-inset transition-colors hover:text-fg focus-visible:text-fg data-popup-open:text-fg data-[filter-active=true]:font-semibold data-[filter-active=true]:text-fg"
        >
          <BaseSelect.Value />
          <MotionChevron variant="flip" className="size-icon-sm" />
        </BaseSelect.Trigger>
        <Select.Popup aria-label="검색 대상" columns={3}>
          {scopeOptions.map((option) => (
            <Select.Item key={option.id} value={option.id}>
              <Select.ItemText>{option.label}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </BaseSelect.Root>
      <span aria-hidden="true" className={`w-px shrink-0 bg-line ${sizeClasses.divider}`} />
      <input
        ref={inputRef}
        type="search"
        aria-label={inputLabel}
        placeholder={inputLabel}
        maxLength={isAdventure ? MAX_ADVENTURE_NAME_LENGTH : MAX_CHARACTER_NAME_LENGTH}
        autoComplete="off"
        spellCheck={false}
        value={name}
        onChange={handleNameChange}
        onFocus={recent.onInputFocus}
        onKeyDown={recent.onInputKeyDown}
        className={`field-input [&::-webkit-search-cancel-button]:hidden ${sizeClasses.input}`}
      />
      {name !== '' && (
        <button
          type="button"
          aria-label="검색어 지우기"
          onClick={clearName}
          className={`${iconButton} ${sizeClasses.clear}`}
        >
          <CloseIcon className={sizeClasses.clearIcon} />
        </button>
      )}
      <button type="submit" aria-label="검색" className={`${iconButton} ${sizeClasses.submit}`}>
        <SearchIcon className={sizeClasses.icon} />
      </button>
      {isAdventure && (
        <RecentAdventureList
          open={recent.open && name === ''}
          size={historySize}
          anchor={boxRef}
          input={inputRef}
          popup={popupRef}
          onClose={recent.close}
          onPick={searchAdventure}
        />
      )}
      {!isAdventure && (!onCharacterSearch || onCharacterSelect) && (
        <RecentCharacterList
          open={recent.open && name === ''}
          size={historySize}
          characterFilter={
            onCharacterSelect && scope !== ALL_CHARACTER_SERVERS ? matchesScope : undefined
          }
          anchor={historyAnchor ?? boxRef}
          input={inputRef}
          popup={popupRef}
          focusOnOpen={!onCharacterSelect}
          hideEmptySections={hideEmptyHistorySections}
          onClose={recent.close}
          {...(onCharacterSelect
            ? { onSelect: selectRecentCharacter }
            : { characterPage, openInNewTab })}
        />
      )}
    </form>
  )
}
