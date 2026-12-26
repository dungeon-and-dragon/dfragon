import { ClientOnly } from '@tanstack/react-router'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { type CharacterIdentity, isSameCharacter } from '#entities/character'
import { AdventureRosterDialog } from '#widgets/character-table'
import { useAdventureRoster } from './hooks/useAdventureRoster'

type RosterControlProps = {
  name: string
  character: CharacterIdentity
  onCharacterChange: (character: CharacterIdentity) => void
}

export function AdventureRosterControl(props: RosterControlProps): React.JSX.Element {
  const { name, character } = props

  return (
    <ClientOnly fallback={<span className="text-fg-adventure">{name}</span>}>
      <RosterControl key={`${character.serverId}/${character.characterId}/${name}`} {...props} />
    </ClientOnly>
  )
}

function RosterControl({
  name,
  character,
  onCharacterChange
}: RosterControlProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const staticName = useRef<HTMLSpanElement>(null)
  const restoreFocus = useRef(false)
  const { adventureName, canOpen, checking, roster, recheck } = useAdventureRoster(character, open)
  const title = adventureName ?? name
  const showTrigger = open || canOpen || checking

  const trackTriggerFocus = useCallback((button: HTMLButtonElement | null) => {
    if (button === null) {
      return
    }

    return () => {
      if (document.activeElement === button) {
        restoreFocus.current = true
      }
    }
  }, [])

  useLayoutEffect(() => {
    if (!open && restoreFocus.current) {
      restoreFocus.current = false
      staticName.current?.focus({ preventScroll: true })
    }
  }, [open, showTrigger])

  function openRoster(event: React.MouseEvent<HTMLButtonElement>): void {
    if (!canOpen) {
      return
    }

    event.currentTarget.focus({ preventScroll: true })
    recheck()
    setOpen(true)
  }

  function closeRoster(): void {
    restoreFocus.current = true
    setOpen(false)
  }

  function selectCharacter(next: CharacterIdentity): void {
    closeRoster()
    if (!isSameCharacter(next, character)) {
      onCharacterChange(next)
    }
  }

  if (!showTrigger) {
    return (
      <span ref={staticName} className="text-fg-adventure" tabIndex={-1}>
        {title}
      </span>
    )
  }

  return (
    <>
      <button
        ref={trackTriggerFocus}
        type="button"
        className="link focus-ring text-fg-adventure"
        aria-haspopup="dialog"
        aria-disabled={!canOpen || undefined}
        onClick={openRoster}
      >
        {title}
      </button>
      {open && (
        <AdventureRosterDialog
          name={title}
          current={character}
          roster={roster}
          retry={recheck}
          close={closeRoster}
          select={selectCharacter}
        />
      )}
    </>
  )
}
