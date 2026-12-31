import {
  Button,
  CloseIcon,
  Dialog,
  type DialogPopupProps,
  IconButton,
  SearchIcon
} from '@dfragon/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentType, type Ref, type RefObject, useRef, useState } from 'react'
import { readOwnedAdventures, readOwnedAdventureRoster, useAccountSession } from '#entities/account'
import type { CharacterIdentity, CharacterSearchQuery } from '#entities/character'
import { characterNameMatches, characterSearchQuery } from '#features/character-search'
import { StateMessage } from '#shared/ui/StateMessage'
import { RosterPages, type RosterCharacter } from './AdventureRosterDialog'
import { rosterCharacterOf } from './roster-character'
import './character-picker.css'

type PickerProps<Selection> = {
  current?: CharacterIdentity | undefined
  SearchBox: ComponentType<{
    size: 'dialog'
    historyAnchor: RefObject<HTMLDivElement | null>
    hideEmptyHistorySections: boolean
    onCharacterSearch: (query: CharacterSearchQuery) => void
    onCharacterSelect: (character: CharacterIdentity) => void
    onQueryChange: () => void
  }>
  loadCharacter: (identity: CharacterIdentity) => Promise<Selection | null>
  onCharacterLoaded: (selection: Selection) => void
}

type PickerResult<Selection> =
  | { status: 'results'; characters: RosterCharacter[] }
  | { status: 'loaded'; selection: Selection }

export function CharacterPickerTrigger({
  placeholder = '캐릭터 불러오기',
  onClick,
  ref
}: {
  placeholder?: string
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
}): React.JSX.Element {
  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="character-picker-trigger focus-ring"
    >
      <span className="character-picker-scope">전체 서버</span>
      <span className="character-picker-divider" aria-hidden="true" />
      <span className="character-picker-placeholder">{placeholder}</span>
      <span className="character-picker-icon" aria-hidden="true">
        <SearchIcon className="size-icon-sm" />
      </span>
    </button>
  )
}

export function CharacterPickerDialog<Selection>({
  open,
  onOpenChange,
  finalFocus,
  ...props
}: PickerProps<Selection> & {
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus?: DialogPopupProps['finalFocus']
}): React.JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Popup
        initialFocus={titleRef}
        finalFocus={finalFocus}
        render={<div className="adventure-roster-dialog character-picker-dialog" />}
      >
        {open && <CharacterPicker {...props} titleRef={titleRef} />}
      </Dialog.Popup>
    </Dialog.Root>
  )
}

function CharacterPicker<Selection>({
  current,
  SearchBox,
  loadCharacter,
  onCharacterLoaded,
  titleRef
}: PickerProps<Selection> & { titleRef: RefObject<HTMLHeadingElement | null> }) {
  const client = useQueryClient()
  const { account, handleError } = useAccountSession()
  const accountId = account?.id
  const headerRowRef = useRef<HTMLDivElement>(null)
  const [results, setResults] = useState<RosterCharacter[] | null>(null)
  const mine = useQuery({
    queryKey: ['character-picker-roster', accountId],
    enabled: accountId !== undefined,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (accountId === undefined) {
        return []
      }
      try {
        const { adventures } = await readOwnedAdventures(accountId, signal)
        const verified = adventures.filter((adventure) => !adventure.needsVerification)
        const rosters = await Promise.all(
          verified.map(({ adventureId }) =>
            readOwnedAdventureRoster({ accountId, adventureId }, signal)
          )
        )

        return rosters.flatMap(({ characters }) =>
          characters.filter((character) => character.visibility !== 'removed')
        )
      } catch (error) {
        if (!signal.aborted) {
          handleError(error)
        }
        throw error
      }
    }
  })

  const search = useMutation({
    mutationFn: async (
      input: CharacterSearchQuery | CharacterIdentity
    ): Promise<PickerResult<Selection>> => {
      let identity: CharacterIdentity
      if ('characterId' in input) {
        identity = input
      } else {
        const rows = await client.fetchQuery(characterSearchQuery(input))
        const matches = characterNameMatches(rows, input.characterName)
        if (matches.status === 'empty') {
          return { status: 'results', characters: [] }
        }

        if (matches.status === 'multiple') {
          return { status: 'results', characters: matches.characters.map(rosterCharacterOf) }
        }

        identity = matches.character
      }

      const selection = await loadCharacter(identity)
      if (selection === null) {
        return { status: 'results', characters: [] }
      }

      return { status: 'loaded', selection }
    }
  })

  function searchOrLoadCharacter(input: CharacterSearchQuery | CharacterIdentity): void {
    if (search.isPending) {
      return
    }

    search.mutate(input, {
      onSuccess(result) {
        if (result.status === 'results') {
          setResults(result.characters)
        } else {
          onCharacterLoaded(result.selection)
        }
      }
    })
  }

  function showMine(): void {
    search.reset()
    setResults(null)
  }

  const characters = results ?? mine.data
  const busy = search.isPending || (results === null && !!account && mine.isLoading)
  const failed = search.isError || (results === null && mine.isError)

  return (
    <div className="adventure-roster-shell" aria-busy={busy}>
      <header className="adventure-roster-header">
        <Dialog.Title ref={titleRef} tabIndex={-1} className="sr-only">
          캐릭터 불러오기
        </Dialog.Title>
        <div ref={headerRowRef} className="character-picker-header-row">
          <SearchBox
            size="dialog"
            historyAnchor={headerRowRef}
            hideEmptyHistorySections
            onCharacterSearch={searchOrLoadCharacter}
            onCharacterSelect={searchOrLoadCharacter}
            onQueryChange={showMine}
          />
          <Dialog.Close
            render={
              <IconButton
                aria-label="닫기"
                icon={<CloseIcon className="size-icon-md" />}
                size="md"
                type="button"
              />
            }
          />
        </div>
      </header>
      {results !== null && account && (
        <div className="character-picker-results-bar">
          <Button type="button" variant="secondary" size="sm" onClick={showMine}>
            내 캐릭터
          </Button>
        </div>
      )}
      {busy && <div className="loading-line loading-line-animated" />}
      {failed && <StateMessage kind="error">캐릭터를 불러오지 못했어요</StateMessage>}
      {characters?.length ? (
        <RosterPages
          key={results ? 'search' : accountId}
          characters={characters}
          current={current}
          openInNewTab={false}
          select={searchOrLoadCharacter}
        />
      ) : (
        !busy &&
        !failed && (
          <div className="adventure-roster-state">
            <StateMessage kind="empty">
              {results ? '검색 결과가 없어요' : '캐릭터 이름을 검색해 주세요'}
            </StateMessage>
          </div>
        )
      )}
    </div>
  )
}
