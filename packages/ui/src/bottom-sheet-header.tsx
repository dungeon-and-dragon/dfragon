import { type PointerEvent, type ReactNode, useRef } from 'react'
import { IconButton, type IconButtonProps } from './icon-button'
import { CloseIcon } from './icons'

const MAX_DISMISS_DISTANCE_PX = 80

export function BottomSheetClose(props: Omit<IconButtonProps, 'aria-label' | 'icon'>) {
  return (
    <IconButton
      {...props}
      type="button"
      aria-label="닫기"
      data-sheet-close=""
      icon={<CloseIcon strokeLinecap="round" />}
    />
  )
}

function DragHandle({ onDismiss }: { onDismiss?: () => void }) {
  const start = useRef<{ y: number; panel: HTMLElement } | null>(null)

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) {
      return
    }

    const panel = event.currentTarget.closest<HTMLElement>('[data-sheet-panel]')

    if (panel) {
      start.current = { y: event.clientY, panel }
      panel.setAttribute('data-swiping', '')
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary && start.current) {
      const { y, panel } = start.current
      panel.style.setProperty('--bottom-sheet-drag', `${Math.max(0, event.clientY - y)}px`)
    }
  }

  function reset(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary && start.current) {
      const { panel } = start.current
      start.current = null
      panel.removeAttribute('data-swiping')
      panel.style.removeProperty('--bottom-sheet-drag')
    }
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary && start.current) {
      const { y, panel } = start.current
      const threshold = Math.min(MAX_DISMISS_DISTANCE_PX, panel.offsetHeight / 3)
      const shouldDismiss = event.clientY - y >= threshold
      reset(event)

      if (shouldDismiss) {
        onDismiss?.()
      }
    }
  }

  return (
    <div
      className="bottom-sheet-handle"
      aria-hidden="true"
      onPointerDown={onDismiss && begin}
      onPointerMove={onDismiss && move}
      onPointerUp={onDismiss && release}
      onPointerCancel={onDismiss && reset}
      onLostPointerCapture={onDismiss && reset}
    />
  )
}

export function BottomSheetHeader({
  title,
  description,
  actions,
  close,
  onDragDismiss
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  close: ReactNode
  onDragDismiss?: () => void
}) {
  return (
    <div className="bottom-sheet-header">
      <DragHandle onDismiss={onDragDismiss} />
      <header className="bottom-sheet-heading">
        <div className="bottom-sheet-heading-text">
          {title}
          {description}
        </div>
        <div className="bottom-sheet-actions">
          {actions}
          {close}
        </div>
      </header>
    </div>
  )
}
