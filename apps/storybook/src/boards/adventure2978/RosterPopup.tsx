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
  CHARACTER_SERVER_NAMES,
  type CharacterIdentity,
  displayJobName,
  isSameCharacter
} from '#entities/character'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterMetric, ScoreValue } from '#widgets/character-table'
import { ADVENTURE_NAME, type RosterCharacter } from './characters.fixture'
import './roster-popup.css'

const PAGE_SIZE = 12
const MOBILE = '(width < 768px)'
const PORTRAIT_CANVAS_WIDTH = 200

export type PopupStatus = 'ready' | 'loading' | 'empty' | 'error'

function CharacterArt({
  imageUrl,
  portraitBounds
}: Pick<RosterCharacter, 'imageUrl' | 'portraitBounds'>): React.JSX.Element {
  const [left, top, width, height] = portraitBounds
  const aspectRatio = width / height

  return (
    <span className="adv2978-art">
      <span
        className="adv2978-art-window"
        style={{
          width: `min(100%, var(--adv2978-art-width), calc(var(--adv2978-art-height) * ${aspectRatio}))`,
          aspectRatio
        }}
      >
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          loading="lazy"
          style={{
            width: `${(PORTRAIT_CANVAS_WIDTH / width) * 100}%`,
            left: `${(-left / width) * 100}%`,
            top: `${(-top / height) * 100}%`
          }}
        />
      </span>
    </span>
  )
}

function DoubleChevron({ direction }: { direction: 'left' | 'right' }): React.JSX.Element {
  const Chevron = direction === 'left' ? ChevronLeftIcon : ChevronRightIcon

  return (
    <span className="adv2978-double-chevron">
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
  const { characterName, imageUrl, portraitBounds, score, serverId, role, fame } = character

  function selectCharacter(): void {
    select(character)
  }

  return (
    <button
      type="button"
      className="adv2978-card focus-ring"
      aria-current={current || undefined}
      onClick={selectCharacter}
    >
      <CharacterArt imageUrl={imageUrl} portraitBounds={portraitBounds} />
      {current && <CheckIcon className="adv2978-current-icon size-icon-sm" />}
      <span className="adv2978-identity">
        <span className="adv2978-name" title={characterName}>
          {characterName}
        </span>
        <span className="adv2978-character-meta">
          <span className="badge bg-inset text-fg-muted">{CHARACTER_SERVER_NAMES[serverId]}</span>
          <span className="adv2978-job">{displayJobName(character, role)}</span>
        </span>
      </span>
      <span className="adv2978-metrics">
        <span className="adv2978-metric">
          <span>명성</span>
          <CharacterMetric kind="fame" value={fame} />
        </span>
        <span className="adv2978-metric">
          <span>{role === 'buffer' ? '버프 점수' : '장비 점수'}</span>
          <ScoreValue score={score ?? undefined} />
        </span>
      </span>
    </button>
  )
}

export function RosterPopup({
  characters,
  current,
  status,
  retry,
  close,
  select
}: {
  characters: readonly RosterCharacter[]
  current: CharacterIdentity
  status: PopupStatus
  retry: () => void
  close: () => void
  select: (character: RosterCharacter) => void
}): React.JSX.Element {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const outsidePress = useRef(false)
  const currentIndex = characters.findIndex((character) => isSameCharacter(character, current))
  const [page, setPage] = useState(() => Math.floor(Math.max(0, currentIndex) / PAGE_SIZE) + 1)
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE).matches)
  const pageCount = Math.ceil(characters.length / PAGE_SIZE)
  const visibleCharacters = characters.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useLayoutEffect(() => {
    const media = window.matchMedia(MOBILE)
    const updateViewport = () => setMobile(media.matches)
    media.addEventListener('change', updateViewport)

    const modal = dialog.current
    modal?.showModal()
    title.current?.focus({ preventScroll: true })

    return () => {
      media.removeEventListener('change', updateViewport)
      modal?.close()
    }
  }, [])

  useLayoutEffect(() => {
    const area = scrollArea.current
    const card = area?.querySelector<HTMLButtonElement>('[aria-current="true"]')

    if (!mobile || status !== 'ready' || area === null || card == null) {
      return
    }

    const revealCurrentCard = () => {
      if (!area.contains(card)) {
        return
      }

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
  }, [mobile, status])

  function changePage(nextPage: number): void {
    setPage(nextPage)

    if (scrollArea.current !== null) {
      scrollArea.current.scrollTop = 0
    }
  }

  function firstPage(): void {
    changePage(1)
  }

  function lastPage(): void {
    changePage(pageCount)
  }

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
      className="adv2978-dialog"
      aria-labelledby={titleId}
      onCancel={cancel}
      onPointerDown={beginPointerPress}
      onPointerUp={endPointerPress}
    >
      <div className="adv2978-shell">
        <header className="adv2978-header">
          <h2 id={titleId} ref={title} tabIndex={-1} className="adv2978-title">
            {ADVENTURE_NAME}
          </h2>
          <IconButton
            aria-label="닫기"
            icon={<CloseIcon className="size-icon-md" />}
            size="md"
            type="button"
            onClick={close}
          />
        </header>
        <div ref={scrollArea} className="adv2978-scroll">
          {status === 'ready' ? (
            <ul className="adv2978-grid">
              {visibleCharacters.map((character) => (
                <li key={`${character.serverId}/${character.characterId}`}>
                  <CharacterCard
                    character={character}
                    current={isSameCharacter(character, current)}
                    select={select}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="adv2978-state">
              {status === 'loading' && <StateMessage kind="pending">받는 중</StateMessage>}
              {status === 'empty' && <StateMessage kind="empty">등록된 캐릭터 없음</StateMessage>}
              {status === 'error' && (
                <>
                  <StateMessage kind="error">캐릭터 목록을 불러오지 못했습니다</StateMessage>
                  <Button size="sm" variant="secondary" onClick={retry}>
                    다시 시도
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
        {status === 'ready' && pageCount > 1 && (
          <footer className="adv2978-footer">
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
      </div>
    </dialog>
  )
}
