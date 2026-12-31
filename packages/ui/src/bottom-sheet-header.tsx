import { type PointerEvent, type ReactNode, useRef } from 'react'
import { IconButton, type IconButtonProps } from './icon-button'
import { CloseIcon } from './icons'
import type { BottomSheetMotionRef } from './use-bottom-sheet-motion'

const MAX_DISMISS_DISTANCE_PX = 80

export function BottomSheetClose(props: Omit<IconButtonProps, 'aria-label' | 'icon'>) {
  return (
    <IconButton
      {...props}
      type="button"
      aria-label="닫기"
      icon={<CloseIcon strokeLinecap="round" />}
    />
  )
}

function DragHandle({
  onDismiss,
  motion
}: {
  onDismiss?: () => void
  motion?: BottomSheetMotionRef
}) {
  const start = useRef<{ y: number; offset: number; threshold: number } | null>(null)

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) {
      return
    }

    const panel = event.currentTarget.closest<HTMLElement>('[data-sheet-panel]')

    if (panel && motion?.current) {
      start.current = {
        y: event.clientY,
        offset: motion.current.startDrag(),
        threshold: Math.min(MAX_DISMISS_DISTANCE_PX, panel.offsetHeight / 3)
      }
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary && start.current) {
      const { y, offset } = start.current
      motion?.current?.moveDrag(Math.max(0, offset + event.clientY - y))
    }
  }

  function reset(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary && start.current) {
      start.current = null
      motion?.current?.endDrag()
    }
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    if (event.isPrimary && start.current) {
      const { y, threshold } = start.current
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
  onDragDismiss,
  motion
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  close: ReactNode
  onDragDismiss?: () => void
  motion?: BottomSheetMotionRef
}) {
  return (
    <div className="bottom-sheet-header">
      <DragHandle onDismiss={onDragDismiss} motion={motion} />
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
