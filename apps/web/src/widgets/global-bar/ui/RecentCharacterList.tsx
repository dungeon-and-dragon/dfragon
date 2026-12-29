import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { CloseIcon, Popover } from '@dfragon/ui'
import {
  CHARACTER_PAGE_PATHS,
  type CharacterPage,
  characterImageUrl,
  displayJobName,
  isMaxLevel,
  ServerBadge,
  type CharacterDisplay,
  CardImage
} from '#entities/character'
import { Link } from '@tanstack/react-router'
import { type KeyboardEvent, type RefObject, useId } from 'react'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import { useFavoriteCharacterStore, FavoriteToggle } from '#features/favorite-character'
import { useRecentCharacterStore } from '#features/recent-characters'
import { moveItemFocus } from '#shared/ui/move-item-focus'

const integer = numberFormatter()
const FAVORITE_ROW_LIMIT = 5

const titleClass = 'm-0 flex h-8 items-center border-b border-line px-4 label'
const listClass = 'm-0 list-none p-0'
// 높이 48px인 다섯 행과 그 사이 구분선 네 개만큼 표시한다.
const recentListClass = `${listClass} max-h-[calc(5*var(--spacing-12)+4px)] overflow-y-auto`

export function RecentCharacterList({
  open,
  size = 'medium',
  characterPage,
  openInNewTab = false,
  anchor,
  input,
  popup,
  onClose
}: {
  open: boolean
  size?: 'medium' | 'large'
  characterPage: CharacterPage
  openInNewTab?: boolean
  anchor: RefObject<HTMLElement | null>
  input: RefObject<HTMLInputElement | null>
  popup: RefObject<HTMLDivElement | null>
  onClose: () => void
}): React.JSX.Element {
  const large = size === 'large'
  const recentCharacters = useRecentCharacterStore((state) => state.recentCharacters)
  const removeRecentCharacter = useRecentCharacterStore((state) => state.removeRecentCharacter)
  const favoriteCharacters = useFavoriteCharacterStore((state) => state.favoriteCharacters)
  const hasSavedCharacters = recentCharacters.length > 0 || favoriteCharacters.length > 0

  function handleOpenChange(next: boolean): void {
    if (!next) {
      onClose()
    }
  }

  // 닫힌 뒤 초점을 이름 칸에 돌려주면 이름 칸이 목록을 또 열므로 닫을 때 초점을 옮기지 않는다. 항목에서 닫을 때만
  // 닫히기 전에 이름 칸으로 옮겨, 초점이 사라지지 않게 한다.
  function handleListKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (event.key === 'Escape') {
      input.current?.focus()

      return
    }
    moveItemFocus(event)
  }

  function remove(character: CharacterDisplay): void {
    removeRecentCharacter(character)
    input.current?.focus()
  }

  // 즐겨찾기를 해제하면 그 줄이 사라져 초점을 잃으므로 이름 칸으로 옮긴다.
  function focusInput(): void {
    input.current?.focus()
  }

  return (
    <Popover.Root open={open && (large || hasSavedCharacters)} onOpenChange={handleOpenChange}>
      <Popover.Popup
        anchor={anchor}
        side="bottom"
        align={large ? 'start' : 'end'}
        sideOffset={6}
        ref={popup}
        aria-label="최근 본 캐릭터와 즐겨찾기"
        initialFocus={input}
        finalFocus={false}
        onKeyDown={handleListKeyDown}
      >
        {/* 팝오버 테두리 1px씩을 빼 팝오버 바깥 폭이 기준 폭과 같게 한다. */}
        {large ? (
          <div className="max-h-[calc(var(--available-height)-2px)] w-[calc(var(--anchor-width)-2px)] overflow-y-auto rounded-[calc(var(--radius-panel)-1px)]">
            <SavedCharacterSections
              characterPage={characterPage}
              openInNewTab={openInNewTab}
              onPick={onClose}
              onFavoriteToggle={focusInput}
              onRemove={remove}
            />
          </div>
        ) : (
          <div className="box-border max-h-[calc(min(480px,var(--available-height))-2px)] w-[min(418px,calc(var(--available-width)-2px))] overflow-y-auto py-1">
            {recentCharacters.length > 0 && (
              <section>
                <h3 className={titleClass}>최근 본 캐릭터</h3>
                <ul className={listClass}>
                  {recentCharacters.map((character) => (
                    <li key={`${character.serverId}/${character.characterId}`} className="relative">
                      <RecentItem
                        character={character}
                        characterPage={characterPage}
                        openInNewTab={openInNewTab}
                        onPick={onClose}
                      />
                      <RemoveButton character={character} onRemove={remove} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {favoriteCharacters.length > 0 && (
              <section>
                <h3 className={titleClass}>즐겨찾기</h3>
                <ul className={listClass}>
                  {favoriteCharacters.slice(0, FAVORITE_ROW_LIMIT).map((character) => (
                    <li key={`${character.serverId}/${character.characterId}`} className="relative">
                      <RecentItem
                        character={character}
                        characterPage={characterPage}
                        openInNewTab={openInNewTab}
                        onPick={onClose}
                      />
                      <span className="absolute end-3 top-1/2 -translate-y-1/2">
                        <FavoriteToggle character={character} onToggle={focusInput} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </Popover.Popup>
    </Popover.Root>
  )
}

function SavedCharacterSections({
  characterPage,
  openInNewTab,
  onPick,
  onFavoriteToggle,
  onRemove
}: {
  characterPage: CharacterPage
  openInNewTab: boolean
  onPick: () => void
  onFavoriteToggle: () => void
  onRemove: (character: CharacterDisplay) => void
}): React.JSX.Element {
  const recentCharacters = useRecentCharacterStore((state) => state.recentCharacters)
  const favoriteCharacters = useFavoriteCharacterStore((state) => state.favoriteCharacters)

  return (
    <>
      <SavedCharacterSection
        title="최근 본 캐릭터"
        emptyMessage="최근 본 캐릭터가 없습니다."
        characters={recentCharacters}
        characterPage={characterPage}
        openInNewTab={openInNewTab}
        onPick={onPick}
        onRemove={onRemove}
      />
      <SavedCharacterSection
        title="즐겨찾기"
        emptyMessage="즐겨찾기한 캐릭터가 없습니다."
        characters={favoriteCharacters.slice(0, FAVORITE_ROW_LIMIT)}
        characterPage={characterPage}
        openInNewTab={openInNewTab}
        onPick={onPick}
        onFavoriteToggle={onFavoriteToggle}
      />
    </>
  )
}

function SavedCharacterSection({
  title,
  emptyMessage,
  characters,
  characterPage,
  openInNewTab,
  onPick,
  onFavoriteToggle,
  onRemove
}: {
  title: string
  emptyMessage: string
  characters: CharacterDisplay[]
  characterPage: CharacterPage
  openInNewTab: boolean
  onPick: () => void
  onFavoriteToggle?: () => void
  onRemove?: (character: CharacterDisplay) => void
}): React.JSX.Element {
  const titleId = useId()
  const rowListClass = onRemove === undefined ? listClass : recentListClass

  return (
    <section aria-labelledby={titleId} className="border-t border-line first:border-t-0">
      <h3 id={titleId} className={`${titleClass} bg-surface`}>
        {title}
      </h3>
      {characters.length === 0 ? (
        <p className="m-0 flex h-12 items-center px-4 text-sm">{emptyMessage}</p>
      ) : (
        <ul className={rowListClass}>
          {characters.map((character) => (
            <li
              key={`${character.serverId}/${character.characterId}`}
              className="flex items-center gap-2 border-b border-line pr-4 transition-colors last:border-b-0 hover:bg-inset"
            >
              <RecentItem
                character={character}
                characterPage={characterPage}
                openInNewTab={openInNewTab}
                large
                onPick={onPick}
              />
              <FavoriteToggle character={character} onToggle={onFavoriteToggle} />
              {onRemove !== undefined && (
                <RemoveButton character={character} onRemove={onRemove} inline />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function RecentItem({
  character,
  characterPage,
  openInNewTab,
  large = false,
  onPick
}: {
  character: CharacterDisplay
  characterPage: CharacterPage
  openInNewTab: boolean
  large?: boolean
  onPick: () => void
}): React.JSX.Element {
  const job = displayJobName(character, character.role)
  const { level } = character
  const showsLevel = !large && level != null && !isMaxLevel(level)

  return (
    <Link
      to={CHARACTER_PAGE_PATHS[characterPage]}
      params={{ serverId: character.serverId, characterId: character.characterId }}
      onClick={onPick}
      {...(openInNewTab ? NEW_TAB_LINK : undefined)}
      className={`flex items-center pl-4 text-fg no-underline transition-colors focus-ring-inset hover:bg-inset focus-visible:bg-inset ${large ? 'box-border h-12 min-w-0 grow gap-3' : 'gap-3 py-2 pr-12'}`}
    >
      <span className="portrait portrait-sm">
        <CardImage src={characterImageUrl(character)} />
      </span>
      <span className="flex min-w-0 grow flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold">{character.characterName}</span>
          {job != null && (
            <span className="shrink-0 text-xs whitespace-nowrap text-fg-muted">{job}</span>
          )}
          {showsLevel && (
            <span className="shrink-0 num text-xs text-fg-subtle">{`Lv ${formatNumber(level)}`}</span>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <ServerBadge serverId={character.serverId} surface="control" />
          <span
            className={`num text-xs font-semibold ${character.fame == null ? 'text-fg-subtle' : 'text-game-fame'}`}
          >
            {character.fame != null ? integer.format(character.fame) : MISSING_VALUE}
          </span>
        </span>
      </span>
    </Link>
  )
}

function RemoveButton({
  character,
  onRemove,
  inline = false
}: {
  character: CharacterDisplay
  onRemove: (character: CharacterDisplay) => void
  inline?: boolean
}): React.JSX.Element {
  function handleClick(): void {
    onRemove(character)
  }

  return (
    <button
      type="button"
      aria-label={`${character.characterName} 최근 목록에서 지우기`}
      onClick={handleClick}
      className={`inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control text-fg-muted transition-colors focus-ring-inset hover:bg-control-hover hover:text-fg ${inline ? '' : 'absolute end-3 top-1/2 -translate-y-1/2'}`}
    >
      <CloseIcon className="size-icon-sm" />
    </button>
  )
}
