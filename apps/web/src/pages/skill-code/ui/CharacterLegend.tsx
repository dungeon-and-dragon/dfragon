import { useEffect, useRef, useState } from 'react'
import { CHARACTER_SERVER_NAMES, type CharacterDisplay } from '#entities/character'
import { CODE_NAMES, type CodeSide } from './code-sides'
import { CodeMarker } from './CodeMarker'

function LegendEntry({
  side,
  character,
  showServer
}: {
  side: CodeSide
  character: CharacterDisplay
  showServer: boolean
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 items-center justify-center gap-2">
      <CodeMarker side={side} />
      <span className="sr-only">{CODE_NAMES[side]} </span>
      <span className="truncate text-sm font-semibold">{character.characterName}</span>
      {showServer && (
        <span className="shrink-0 text-xs text-fg-muted">
          {CHARACTER_SERVER_NAMES[character.serverId]}
        </span>
      )}
    </span>
  )
}

export function CharacterLegend({
  a,
  b
}: {
  a?: CharacterDisplay
  b?: CharacterDisplay
}): React.JSX.Element {
  const boundary = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const showServer = a?.characterName === b?.characterName && a?.serverId !== b?.serverId

  useEffect(() => {
    const target = boundary.current
    if (!target || typeof IntersectionObserver === 'undefined') {
      return
    }

    const observer = new IntersectionObserver(([entry]) => {
      setVisible(!entry.isIntersecting && entry.boundingClientRect.bottom < 0)
    })
    observer.observe(target)

    return () => observer.disconnect()
  }, [])

  return (
    <>
      <span
        ref={boundary}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-y-(--site-sticky-top) min-[768px]:hidden"
      />
      {visible && (
        <div
          data-clarity-mask="true"
          className="fixed inset-x-0 top-(--site-sticky-top) z-sticky flex h-control-sm items-center justify-evenly gap-3 border-b border-line bg-canvas px-3 min-[768px]:hidden"
        >
          {a && <LegendEntry side="a" character={a} showServer={showServer} />}
          {b && <LegendEntry side="b" character={b} showServer={showServer} />}
        </div>
      )}
    </>
  )
}
