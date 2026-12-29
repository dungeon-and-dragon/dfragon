import { ChevronDownIcon, ChevronUpIcon, IconButton } from '@dfragon/ui'
import type { OrderTargets } from './useOrderDraft'

export function OrderButtons<T>({
  name,
  targets,
  disabled,
  onMove,
  adjacentOnly = false
}: {
  name: string
  targets: OrderTargets<T>
  disabled: boolean
  onMove: (target: T) => void
  adjacentOnly?: boolean
}): React.JSX.Element {
  const { first, previous, next, last } = targets

  function moveFirst(): void {
    if (first !== undefined) {
      onMove(first)
    }
  }

  function moveUp(): void {
    if (previous !== undefined) {
      onMove(previous)
    }
  }

  function moveDown(): void {
    if (next !== undefined) {
      onMove(next)
    }
  }

  function moveLast(): void {
    if (last !== undefined) {
      onMove(last)
    }
  }

  return (
    <>
      {!adjacentOnly && (
        <IconButton
          size="sm"
          aria-label={`${name} 최상단으로`}
          title={`${name} 최상단으로`}
          disabled={disabled || first === undefined}
          onClick={moveFirst}
          icon={<EdgeArrow />}
        />
      )}
      <IconButton
        size="sm"
        aria-label={`${name} 위로`}
        title={`${name} 위로`}
        disabled={disabled || previous === undefined}
        onClick={moveUp}
        icon={<ChevronUpIcon />}
      />
      <IconButton
        size="sm"
        aria-label={`${name} 아래로`}
        title={`${name} 아래로`}
        disabled={disabled || next === undefined}
        onClick={moveDown}
        icon={<ChevronDownIcon />}
      />
      {!adjacentOnly && (
        <IconButton
          size="sm"
          aria-label={`${name} 최하단으로`}
          title={`${name} 최하단으로`}
          disabled={disabled || last === undefined}
          onClick={moveLast}
          icon={<EdgeArrow down />}
        />
      )}
    </>
  )
}

function EdgeArrow({ down = false }: { down?: boolean }): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className={down ? 'rotate-180' : undefined}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 4h12M7 13l5-5 5 5M12 8v12" />
    </svg>
  )
}
