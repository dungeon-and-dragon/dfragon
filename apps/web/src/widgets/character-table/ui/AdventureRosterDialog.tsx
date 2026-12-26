import {
  Button,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  IconButton,
  Pagination
} from '@dfragon/ui'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  characterImageUrl,
  CHARACTER_SERVER_NAMES,
  type CharacterIdentity,
  displayJobName,
  isSameCharacter
} from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { StateMessage } from '#shared/ui/StateMessage'
import type { PublicAdventure } from '#entities/adventure-guild'
import { CharacterMetric } from './CharacterMetric'
import { ScoreValue } from './ScoreValue'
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

function CharacterCard({
  character,
  current,
  select
}: {
  character: RosterCharacter
  current: boolean
  select: (character: RosterCharacter) => void
}): React.JSX.Element {
  const { characterName, score, serverId, role, fame } = character
  const [imageFailed, setImageFailed] = useState(false)

  function selectCharacter(): void {
    select(character)
  }

  function showMissingImage(): void {
    setImageFailed(true)
  }

  return (
    <button
      type="button"
      className="adventure-roster-card focus-ring"
      aria-current={current || undefined}
      onClick={selectCharacter}
    >
      <span className="adventure-roster-art">
        {imageFailed ? (
          <span role="img" aria-label="캐릭터 이미지 없음" className="text-fg-subtle">
            {MISSING_VALUE}
          </span>
        ) : (
          <img
            src={characterImageUrl(character)}
            alt=""
            draggable={false}
            onError={showMissingImage}
          />
        )}
      </span>
      {current && <CheckIcon className="adventure-roster-current-icon size-icon-sm" />}
      <span className="adventure-roster-identity">
        <span className="adventure-roster-name" title={characterName}>
          {characterName}
        </span>
        <span className="adventure-roster-character-meta">
          <span className="badge bg-inset text-fg-muted">{CHARACTER_SERVER_NAMES[serverId]}</span>
          <span className="adventure-roster-job">{displayJobName(character, role)}</span>
        </span>
      </span>
      <span className="adventure-roster-metrics">
        <span className="adventure-roster-metric">
          <span>명성</span>
          <CharacterMetric kind="fame" value={fame} />
        </span>
        <span className="adventure-roster-metric">
          <span>{role === 'buffer' ? '버프 점수' : '장비 점수'}</span>
          <ScoreValue score={score ?? undefined} />
        </span>
      </span>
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
  select
}: {
  name: string
  current?: CharacterIdentity | undefined
  roster: RosterState
  emptyMessage?: string
  retry: () => void
  close: () => void
  select: (character: RosterCharacter) => void
}): React.JSX.Element {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const outsidePress = useRef(false)

  useLayoutEffect(() => {
    const modal = dialog.current
    const opener = document.activeElement

    modal?.showModal()
    title.current?.focus({ preventScroll: true })

    return () => {
      modal?.close()
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [])

  function cancel(event: React.SyntheticEvent<HTMLDialogElement>): void {
    event.preventDefault()
    close()
  }

  function beginPointerPress(event: React.PointerEvent<HTMLDialogElement>): void {
    outsidePress.current = event.target === event.currentTarget
  }

  function endPointerPress(event: React.PointerEvent<HTMLDialogElement>): void {
    if (outsidePress.current && event.target === event.currentTarget) {
      close()
    }
  }

  return (
    <dialog
      ref={dialog}
      className="adventure-roster-dialog"
      aria-labelledby={titleId}
      onCancel={cancel}
      onPointerDown={beginPointerPress}
      onPointerUp={endPointerPress}
    >
      <div className="adventure-roster-shell">
        <header className="adventure-roster-header">
          <h2 id={titleId} ref={title} tabIndex={-1} className="adventure-roster-title">
            {name}
          </h2>
          <IconButton
            aria-label="닫기"
            icon={<CloseIcon className="size-icon-md" />}
            size="md"
            type="button"
            onClick={close}
          />
        </header>
        {roster.status === 'ready' ? (
          <RosterPages characters={roster.characters} current={current} select={select} />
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
    </dialog>
  )
}

function RosterPages({
  characters,
  current,
  select
}: {
  characters: readonly RosterCharacter[]
  current?: CharacterIdentity | undefined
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

    const card = area.querySelector<HTMLButtonElement>('[aria-current="true"]')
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
              <CharacterCard
                character={character}
                current={current !== undefined && isSameCharacter(character, current)}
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
