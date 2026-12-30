import { Chip } from '@dfragon/ui'
import type { KeyboardEvent } from 'react'
import { CODE_NAMES, COMPARISON_NAME, type ViewMode } from './code-sides'
import { CodeMarker } from './CodeMarker'

const VIEW_ITEMS = ['a', 'b', 'compare'] as const

export function ViewSwitch({
  canCompare,
  value,
  onChange
}: {
  canCompare: boolean
  value: ViewMode
  onChange: (mode: ViewMode) => void
}): React.JSX.Element {
  function moveFocus(event: KeyboardEvent<HTMLDivElement>): void {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = buttons.findIndex((button) => button === event.target)
    if (index < 0) {
      return
    }

    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + buttons.length - 1) % buttons.length
        break
      case 'ArrowRight':
        next = (index + 1) % buttons.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = buttons.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    buttons[next].focus()
  }

  return (
    <div role="group" aria-label="보기 전환" className="chip-group" onKeyDown={moveFocus}>
      {VIEW_ITEMS.map((mode) => {
        if (mode === 'compare' && !canCompare) {
          return null
        }

        function selectMode(): void {
          onChange(mode)
        }

        return (
          <Chip
            key={mode}
            pressed={value === mode}
            onPressedChange={selectMode}
            aria-label={mode === 'compare' ? COMPARISON_NAME : `${CODE_NAMES[mode]} 보기`}
            tabIndex={value === mode ? 0 : -1}
          >
            {mode === 'compare' ? '비교' : <CodeMarker side={mode} />}
          </Chip>
        )
      })}
    </div>
  )
}
