import {
  Button,
  Checkbox,
  ChevronLeftIcon,
  ChevronRightIcon,
  IconButton,
  Popover,
  RefreshIcon
} from '@dfragon/ui'
import type { TableColumnState } from '@dfragon/ui'
import { useLayoutEffect, useRef } from 'react'
import type { DragEvent, KeyboardEvent, MouseEvent, TouchEvent } from 'react'
import type { ColumnSettingItem } from './table-column-layout'

const RESIZE_STEP = 8

export function ColumnDragGrip({
  columnId,
  mimeType,
  onDragColumn
}: {
  columnId: string
  mimeType: string
  onDragColumn?: (event: DragEvent<HTMLElement>, columnId: string) => void
}): React.JSX.Element {
  function handleDragStart(event: DragEvent<HTMLElement>): void {
    event.stopPropagation()
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(mimeType, columnId)
    onDragColumn?.(event, columnId)
  }

  return (
    <span aria-hidden="true" className="table-col-grip" draggable onDragStart={handleDragStart}>
      <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true">
        <circle cx="2.5" cy="2.5" r="1.15" />
        <circle cx="7.5" cy="2.5" r="1.15" />
        <circle cx="2.5" cy="7" r="1.15" />
        <circle cx="7.5" cy="7" r="1.15" />
        <circle cx="2.5" cy="11.5" r="1.15" />
        <circle cx="7.5" cy="11.5" r="1.15" />
      </svg>
    </span>
  )
}

function headerWidth(handle: HTMLButtonElement): number | undefined {
  return handle.closest('th')?.getBoundingClientRect().width
}

export function ColumnResizeHandle({
  column,
  label,
  className
}: {
  className?: string
  column: TableColumnState
  label: string
}): React.JSX.Element | null {
  if (!column.canResize) {
    return null
  }

  function handleMouseDown(event: MouseEvent<HTMLButtonElement>): void {
    column.resizeHandler(event, headerWidth(event.currentTarget))
  }

  function handleTouchStart(event: TouchEvent<HTMLButtonElement>): void {
    column.resizeHandler(event, headerWidth(event.currentTarget))
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    event.stopPropagation()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    const delta = event.key === 'ArrowLeft' ? -RESIZE_STEP : RESIZE_STEP
    column.resizeBy(delta, headerWidth(event.currentTarget))
  }

  return (
    <button
      type="button"
      className={className ? `table-col-resize ${className}` : 'table-col-resize'}
      aria-label={`${label} 열 너비 조절`}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    />
  )
}

function ColumnSettingRow({
  item,
  previousId,
  nextId,
  disabled,
  onToggleVisibility,
  onMoveColumn
}: {
  item: ColumnSettingItem
  previousId: string | undefined
  nextId: string | undefined
  disabled: boolean
  onToggleVisibility: (id: string, visible: boolean) => void
  onMoveColumn: (fromId: string, toId: string) => void
}): React.JSX.Element {
  const moveButtonsRef = useRef<HTMLDivElement>(null)
  const pendingFocusRef = useRef<HTMLButtonElement | null>(null)

  useLayoutEffect(() => {
    const button = pendingFocusRef.current
    if (button === null) {
      return
    }

    pendingFocusRef.current = null
    const target = button.disabled
      ? moveButtonsRef.current?.querySelector<HTMLButtonElement>('button:enabled')
      : button
    target?.focus()
  })

  function handleCheckedChange(checked: boolean): void {
    onToggleVisibility(item.id, checked)
  }

  function handleMoveLeft(event: MouseEvent<HTMLButtonElement>): void {
    if (previousId !== undefined) {
      pendingFocusRef.current = event.currentTarget
      onMoveColumn(item.id, previousId)
    }
  }

  function handleMoveRight(event: MouseEvent<HTMLButtonElement>): void {
    if (nextId !== undefined) {
      pendingFocusRef.current = event.currentTarget
      onMoveColumn(item.id, nextId)
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 text-sm text-fg">
      <label className="flex min-w-0 items-center gap-2">
        <Checkbox
          checked={item.visible}
          disabled={disabled || !item.canHide}
          onCheckedChange={handleCheckedChange}
        />
        <span className="truncate">{item.label}</span>
      </label>
      <div ref={moveButtonsRef} className="flex shrink-0 items-center">
        <IconButton
          aria-label={`${item.label} 열 왼쪽으로 이동`}
          size="sm"
          icon={<ChevronLeftIcon className="size-icon-sm" />}
          disabled={disabled || !item.canReorder || previousId === undefined}
          onClick={handleMoveLeft}
        />
        <IconButton
          aria-label={`${item.label} 열 오른쪽으로 이동`}
          size="sm"
          icon={<ChevronRightIcon className="size-icon-sm" />}
          disabled={disabled || !item.canReorder || nextId === undefined}
          onClick={handleMoveRight}
        />
      </div>
    </div>
  )
}

export function TableColumnSettings({
  items,
  hasChanges,
  disabled = false,
  onToggleVisibility,
  onMoveColumn,
  onReset
}: {
  items: readonly ColumnSettingItem[]
  hasChanges: boolean
  disabled?: boolean
  onToggleVisibility: (id: string, visible: boolean) => void
  onMoveColumn: (fromId: string, toId: string) => void
  onReset: () => void
}): React.JSX.Element {
  const fixedItems = items.filter((item) => !item.canHide && !item.canReorder)
  const configurableItems = items.filter((item) => item.canHide || item.canReorder)

  return (
    <div className="flex items-center gap-2">
      {hasChanges && (
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onReset}>
          <RefreshIcon className="size-icon-sm" /> 초기화
        </Button>
      )}
      <Popover.Root>
        <Popover.Trigger
          render={
            <Button size="sm" disabled={disabled}>
              열 설정
            </Button>
          }
        />
        <Popover.Popup>
          <div className="flex max-h-[var(--available-height)] min-w-[224px] flex-col gap-2 p-3">
            <Popover.Title>열 설정</Popover.Title>
            <div className="grid max-h-[min(60dvh,360px)] gap-2 overflow-y-auto">
              {fixedItems.map((item) => {
                const badge = item.pinned ? '고정' : '필수'

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 text-sm text-fg"
                  >
                    <span className="font-semibold">{item.label}</span>
                    <span className="text-xs text-fg-subtle">{badge}</span>
                  </div>
                )
              })}
              {configurableItems.map((item, index) => (
                <ColumnSettingRow
                  key={item.id}
                  item={item}
                  previousId={configurableItems[index - 1]?.id}
                  nextId={configurableItems[index + 1]?.id}
                  disabled={disabled}
                  onToggleVisibility={onToggleVisibility}
                  onMoveColumn={onMoveColumn}
                />
              ))}
            </div>
          </div>
        </Popover.Popup>
      </Popover.Root>
    </div>
  )
}
