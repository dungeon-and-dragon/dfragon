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
import { Link } from '@tanstack/react-router'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  CHARACTER_PAGE_PATHS,
  type CharacterIdentity,
  displayJobName,
  isSameCharacter
} from '#entities/character'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import { StateMessage } from '#shared/ui/StateMessage'
import type { PublicAdventure } from '#entities/adventure-guild'
import { CharacterCardContent } from './CharacterCardContent'
import './adventure-roster.css'

export type RosterCharacter = PublicAdventure['characters'][number]
export type RosterState =
  | { status: 'loading' | 'error' | 'empty' }
  | { status: 'ready'; characters: readonly RosterCharacter[] }

const PAGE_SIZE = 12

function DoubleChevron({ direction }: { direction: 'left' | 'right' }): React.JSX.Element {
  const Chevron = direction === 'left' ? ChevronLeftIcon : ChevronRightIcon

  return (
    <span className="adventure-roster-double-chevron">
      <Chevron className="size-icon-sm" />
      <Chevron className="size-icon-sm" />
    </span>
  )
}

function RosterCard({
  character,
  current,
  openInNewTab,
  select
}: {
  character: RosterCharacter
  current: boolean
  openInNewTab: boolean
  select: (character: RosterCharacter) => void
}): React.JSX.Element {
  function selectCharacter(): void {
    select(character)
  }

  const content = (
    <>
      <CharacterCardContent
        character={character}
        job={displayJobName(character, character.role)}
        scoreLabel={character.role === 'buffer' ? '버프 점수' : '장비 점수'}
      />
      {current && <CheckIcon className="adventure-roster-current-icon size-icon-sm" />}
    </>
  )

  if (openInNewTab) {
    return (
      <Link
        to={CHARACTER_PAGE_PATHS.detail}
        params={{ serverId: character.serverId, characterId: character.characterId }}
        draggable={false}
        className="character-card focus-ring"
        aria-current={current || undefined}
        {...NEW_TAB_LINK}
      >
        {content}
      </Link>
    )
  }

  return (
    <button
      type="button"
      className="character-card focus-ring"
      aria-current={current || undefined}
      onClick={selectCharacter}
    >
      {content}
    </button>
  )
}

export function AdventureRosterDialog({
  name,
  current,
  roster,
  emptyMessage = '등록된 캐릭터 없음',
  retry,
  close,
  select,
  compactPair = false,
  openInNewTab = false
}: {
  name: string
  current?: CharacterIdentity | undefined
  roster: RosterState
  emptyMessage?: string
  retry: () => void
  close: () => void
  select: (character: RosterCharacter) => void
  compactPair?: boolean
  openInNewTab?: boolean | undefined
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const selection = useRef<RosterCharacter | null>(null)

  // 창을 열 때 이 컴포넌트도 함께 마운트되므로 첫 프레임에 닫힌 상태에서 시작한다.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setOpen(true))

    return () => cancelAnimationFrame(frame)
  }, [])

  function selectAfterClose(character: RosterCharacter): void {
    selection.current = character
    setOpen(false)
  }

  function finishChange(shown: boolean): void {
    if (shown) {
      return
    }

    if (selection.current !== null) {
      select(selection.current)
    } else {
      close()
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={finishChange}>
      <Dialog.Popup
        initialFocus={title}
        render={
          <div
            className="adventure-roster-dialog"
            data-compact-pair={
              compactPair && roster.status === 'ready' && roster.characters.length === 2
                ? ''
                : undefined
            }
          />
        }
      >
        <div className="adventure-roster-shell">
          <header className="adventure-roster-header">
            <Dialog.Title ref={title} tabIndex={-1} className="adventure-roster-title">
              {name}
            </Dialog.Title>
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
          {roster.status === 'ready' ? (
            <RosterPages
              characters={roster.characters}
              current={current}
              openInNewTab={openInNewTab}
              select={selectAfterClose}
            />
          ) : (
            <div className="adventure-roster-scroll">
              <div className="adventure-roster-state">
                {roster.status === 'loading' && <StateMessage kind="pending">받는 중</StateMessage>}
                {roster.status === 'empty' && (
                  <StateMessage kind="empty">{emptyMessage}</StateMessage>
                )}
                {roster.status === 'error' && (
                  <>
                    <StateMessage kind="error">캐릭터 목록을 불러오지 못했습니다</StateMessage>
                    <Button size="sm" variant="secondary" onClick={retry}>
                      다시 시도
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  )
}

export function RosterPages({
  characters,
  current,
  openInNewTab,
  select
}: {
  characters: readonly RosterCharacter[]
  current?: CharacterIdentity | undefined
  openInNewTab: boolean
  select: (character: RosterCharacter) => void
}): React.JSX.Element {
  const scrollArea = useRef<HTMLDivElement>(null)
  const footer = useRef<HTMLElement>(null)
  const pageControl = useRef<Element | null>(null)
  const currentIndex =
    current !== undefined ? characters.findIndex((item) => isSameCharacter(item, current)) : -1
  const initialPage = Math.floor(Math.max(0, currentIndex) / PAGE_SIZE) + 1
  const [selectedPage, setPage] = useState<number>()
  const page = selectedPage ?? initialPage
  const pageCount = Math.ceil(characters.length / PAGE_SIZE)
  const visibleCharacters = characters.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useLayoutEffect(() => {
    const area = scrollArea.current

    if (area === null) {
      return
    }

    if (selectedPage !== undefined) {
      area.scrollTop = 0
      const control = pageControl.current
      if (control !== null && (!control.isConnected || control.matches(':disabled'))) {
        footer.current?.focus({ preventScroll: true })
      }

      return
    }

    const card = area.querySelector('[aria-current="true"]')
    if (card === null) {
      return
    }

    const revealCurrentCard = () => {
      const { top, bottom } = card.getBoundingClientRect()
      const viewport = area.getBoundingClientRect()

      if (top < viewport.top) {
        area.scrollTop -= Math.ceil(viewport.top - top)
      } else if (bottom > viewport.bottom) {
        area.scrollTop += Math.ceil(bottom - viewport.bottom)
      }
    }

    revealCurrentCard()
    const observer = new ResizeObserver(revealCurrentCard)
    observer.observe(area)
    observer.observe(card)

    return () => observer.disconnect()
  }, [selectedPage])

  function changePage(nextPage: number): void {
    pageControl.current = footer.current?.contains(document.activeElement)
      ? document.activeElement
      : null
    setPage(nextPage)
  }

  function firstPage(): void {
    changePage(1)
  }

  function lastPage(): void {
    changePage(pageCount)
  }

  return (
    <>
      <div ref={scrollArea} className="adventure-roster-scroll">
        <ul className="adventure-roster-grid">
          {visibleCharacters.map((character) => (
            <li key={`${character.serverId}/${character.characterId}`}>
              <RosterCard
                character={character}
                current={current !== undefined && isSameCharacter(character, current)}
                openInNewTab={openInNewTab}
                select={select}
              />
            </li>
          ))}
        </ul>
      </div>
      {pageCount > 1 && (
        <footer ref={footer} tabIndex={-1} className="adventure-roster-footer">
          <IconButton
            aria-label="첫 페이지"
            disabled={page === 1}
            icon={<DoubleChevron direction="left" />}
            size="sm"
            type="button"
            onClick={firstPage}
          />
          <Pagination
            aria-label="모험단 캐릭터 페이지"
            page={page}
            pageCount={pageCount}
            onPageChange={changePage}
          />
          <IconButton
            aria-label="마지막 페이지"
            disabled={page === pageCount}
            icon={<DoubleChevron direction="right" />}
            size="sm"
            type="button"
            onClick={lastPage}
          />
        </footer>
      )}
    </>
  )
}
