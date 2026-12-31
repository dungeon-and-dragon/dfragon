import {
  Button,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  Dialog,
  IconButton,
  Pagination
} from '@dfragon/ui'
import { useRef, useState } from 'react'
import {
  CHARACTER_SERVER_NAMES,
  type CharacterIdentity,
  type CharacterSearchQuery,
  displayJobName,
  isSameCharacter
} from '#entities/character'
import { CharacterCardContent, type RosterCharacter } from '#widgets/character-table'
import { CharacterSearchBox } from '#widgets/global-bar'
import {
  BOARD_ADVENTURE_NAME,
  type BoardCharacterProfile,
  boardCharacterProfileOf,
  enchantsBoardCharacters,
  enchantsBoardRoster
} from './enchants-board.fixture'

const PAGE_SIZE = 12

function DoubleChevron({ direction }: { direction: 'left' | 'right' }): React.JSX.Element {
  const Chevron = direction === 'left' ? ChevronLeftIcon : ChevronRightIcon

  return (
    <span className="enchants-picker-double-chevron">
      <Chevron className="size-icon-sm" />
      <Chevron className="size-icon-sm" />
    </span>
  )
}

function PickerCard({
  character,
  current,
  onSelect
}: {
  character: RosterCharacter
  current: boolean
  onSelect: (character: RosterCharacter) => void
}): React.JSX.Element {
  function handleClick(): void {
    onSelect(character)
  }

  return (
    <button
      type="button"
      className="character-card focus-ring"
      aria-current={current || undefined}
      onClick={handleClick}
    >
      <CharacterCardContent
        character={character}
        job={displayJobName(character, character.role)}
        scoreLabel={character.role === 'buffer' ? '버프 점수' : '장비 점수'}
      />
      {current && <CheckIcon className="enchants-picker-current-icon size-icon-sm" />}
    </button>
  )
}

function toRosterServerId(serverId: string): RosterCharacter['serverId'] {
  if (serverId in CHARACTER_SERVER_NAMES) {
    return serverId as RosterCharacter['serverId']
  }

  return 'cain'
}

function searchCharactersInBoard(query: CharacterSearchQuery): RosterCharacter[] {
  const keyword = query.characterName.trim().toLowerCase()
  const matched = enchantsBoardRoster.filter((character) => {
    const serverOk = query.serverId === 'all' || character.serverId === query.serverId
    const nameOk =
      character.characterName.toLowerCase().includes(keyword) ||
      (character.jobGrowName ?? '').toLowerCase().includes(keyword)

    return serverOk && nameOk
  })

  if (matched.length > 0) {
    return matched
  }

  const serverId = toRosterServerId(query.serverId)
  const template = enchantsBoardRoster[0]

  return [
    {
      ...template,
      serverId,
      characterId: `story-character-search-${keyword}`,
      characterName: query.characterName.trim()
    }
  ]
}

export function CharacterPickerDialog({
  open,
  current,
  onOpenChange,
  onSelect
}: {
  open: boolean
  current: CharacterIdentity | undefined
  onOpenChange: (open: boolean) => void
  onSelect: (profile: BoardCharacterProfile) => void
}): React.JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [searchQuery, setSearchQuery] = useState<CharacterSearchQuery | null>(null)
  const [page, setPage] = useState(1)

  const list = searchQuery !== null ? searchCharactersInBoard(searchQuery) : enchantsBoardRoster
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const visible = list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  function handleSearch(query: CharacterSearchQuery): void {
    setSearchQuery(query)
    setPage(1)
  }

  function handleShowMine(): void {
    setSearchQuery(null)
    setPage(1)
  }

  function handleSelectCard(roster: RosterCharacter): void {
    const existing = enchantsBoardCharacters.find((item) => isSameCharacter(item.roster, roster))
    const profile = existing ?? boardCharacterProfileOf(roster, 0, false)

    onSelect(profile)
    onOpenChange(false)
    setSearchQuery(null)
    setPage(1)
  }

  function firstPage(): void {
    setPage(1)
  }

  function lastPage(): void {
    setPage(pageCount)
  }

  const headerTitle =
    searchQuery !== null ? `"${searchQuery.characterName}" 검색 결과` : BOARD_ADVENTURE_NAME

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Popup initialFocus={titleRef} render={<div className="enchants-picker-dialog" />}>
        <div className="enchants-picker-shell">
          <header className="enchants-picker-header">
            <Dialog.Title ref={titleRef} tabIndex={-1} className="sr-only">
              {headerTitle}
            </Dialog.Title>
            <div className="enchants-picker-search">
              <CharacterSearchBox
                size="large"
                initialQuery={searchQuery ?? undefined}
                onCharacterSearch={handleSearch}
              />
              {searchQuery !== null && (
                <Button type="button" variant="secondary" size="md" onClick={handleShowMine}>
                  내 캐릭터
                </Button>
              )}
            </div>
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
          </header>

          <div className="enchants-picker-scroll">
            <ul className="enchants-picker-grid">
              {visible.map((character) => (
                <li key={`${character.serverId}/${character.characterId}`}>
                  <PickerCard
                    character={character}
                    current={current !== undefined && isSameCharacter(character, current)}
                    onSelect={handleSelectCard}
                  />
                </li>
              ))}
            </ul>
          </div>

          {pageCount > 1 && (
            <footer className="enchants-picker-footer">
              <IconButton
                aria-label="첫 페이지"
                disabled={safePage === 1}
                icon={<DoubleChevron direction="left" />}
                size="sm"
                type="button"
                onClick={firstPage}
              />
              <Pagination
                aria-label="모험단 캐릭터 페이지"
                page={safePage}
                pageCount={pageCount}
                onPageChange={setPage}
              />
              <IconButton
                aria-label="마지막 페이지"
                disabled={safePage === pageCount}
                icon={<DoubleChevron direction="right" />}
                size="sm"
                type="button"
                onClick={lastPage}
              />
            </footer>
          )}
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  )
}
