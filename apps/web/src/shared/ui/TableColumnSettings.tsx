import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import {
  BottomSheet,
  Button,
  SlidersIcon,
  Switch,
  ChevronUpIcon,
  ChevronDownIcon,
  Checkbox,
  ChevronLeftIcon,
  ChevronRightIcon,
  DotsSixVerticalIcon,
  IconButton,
  MinusIcon,
  PinIcon,
  PlusIcon,
  Popover,
  RefreshIcon
} from '@dfragon/ui'
import type { TableColumnState } from '@dfragon/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import type { DragEvent, KeyboardEvent, MouseEvent } from 'react'
import type { ColumnSettingItem } from './table-column-layout'
import { type ColumnSettingsTable, useTouchPointer } from './table-column-resize'

const RESIZE_STEP = 8
const DESKTOP_ROW = 'flex items-center justify-between gap-3 text-sm text-fg'
const TOUCH_ROW = 'table-column-settings-row items-center text-sm text-fg'

export function ColumnDragGrip({
  columnId,
  mimeType,
  onDragColumn
}: {
  columnId: string
  mimeType: string
  onDragColumn?: (event: DragEvent<HTMLElement>, columnId: string) => void
}): React.JSX.Element | null {
  const touchPointer = useTouchPointer()
  if (touchPointer) {
    return null
  }

  function handleDragStart(event: DragEvent<HTMLElement>): void {
    event.stopPropagation()
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(mimeType, columnId)
    onDragColumn?.(event, columnId)
  }

  return (
    <span aria-hidden="true" className="table-col-grip" draggable onDragStart={handleDragStart}>
      <DotsSixVerticalIcon className="size-icon-sm" />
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
  const touchPointer = useTouchPointer()
  if (!column.canResize || touchPointer) {
    return null
  }

  function handleMouseDown(event: MouseEvent<HTMLButtonElement>): void {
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
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    />
  )
}

type SettingItem = ColumnSettingItem & { canPin?: boolean }

function ColumnWidthButtons({
  item,
  disabled,
  resize
}: {
  item: SettingItem
  disabled: boolean
  resize: ColumnSettingsTable
}): React.JSX.Element {
  const { table, getHeader } = resize
  const column = table.getColumn(item.id)
  const columnIndex = table.visibleColumns.findIndex(({ id }) => id === item.id)
  const savedSize = table.columnSizing[item.id]
  const [renderedWidth, setRenderedWidth] = useState(0)

  useLayoutEffect(() => {
    const header = getHeader(columnIndex)
    if (header === undefined) {
      return undefined
    }

    const observer = new ResizeObserver(() =>
      setRenderedWidth(header.getBoundingClientRect().width)
    )
    observer.observe(header)

    return () => observer.disconnect()
  }, [columnIndex, getHeader])

  function handleNarrower(): void {
    column?.resizeBy(-RESIZE_STEP, getHeader(columnIndex)?.getBoundingClientRect().width)
  }

  function handleWider(): void {
    column?.resizeBy(RESIZE_STEP, getHeader(columnIndex)?.getBoundingClientRect().width)
  }

  const width = savedSize ?? (renderedWidth || column?.size || 0)
  const cannotResize = disabled || !item.visible || column?.canResize !== true || !column.visible

  return (
    <div className="flex shrink-0 items-center gap-2">
      <IconButton
        aria-label={`${item.label} 열 너비 줄이기`}
        size="sm"
        icon={<MinusIcon />}
        disabled={cannotResize || width <= column.minSize}
        onClick={handleNarrower}
      />
      <IconButton
        aria-label={`${item.label} 열 너비 늘리기`}
        size="sm"
        icon={<PlusIcon />}
        disabled={cannotResize || width >= column.maxSize}
        onClick={handleWider}
      />
    </div>
  )
}

function ColumnSettingRow({
  item,
  vertical = false,
  previousId,
  nextId,
  disabled,
  resize,
  onToggleVisibility,
  onTogglePin,
  onMoveColumn
}: {
  item: SettingItem
  vertical?: boolean
  previousId: string | undefined
  nextId: string | undefined
  disabled: boolean
  resize?: ColumnSettingsTable
  onTogglePin?: (id: string) => void
  onToggleVisibility: (id: string, visible: boolean) => void
  onMoveColumn: (fromId: string, toId: string) => void
}): React.JSX.Element {
  const PreviousIcon = vertical ? ChevronUpIcon : ChevronLeftIcon
  const NextIcon = vertical ? ChevronDownIcon : ChevronRightIcon
  const moveButtonsRef = useRef<HTMLDivElement>(null)
  const pendingFocusRef = useRef<HTMLButtonElement | null>(null)

  useLayoutEffect(() => {
    const button = pendingFocusRef.current
    if (button === null) {
      return
    }

    pendingFocusRef.current = null
    const target = button.disabled
      ? moveButtonsRef.current?.querySelector<HTMLButtonElement>(
          'button:enabled:not([aria-pressed])'
        )
      : button
    target?.focus()
  })

  function handleTogglePin(): void {
    onTogglePin?.(item.id)
  }

  function handleCheckedChange(checked: boolean): void {
    onToggleVisibility(item.id, checked)
  }

  function moveToPreviousColumn(event: MouseEvent<HTMLButtonElement>): void {
    if (previousId !== undefined) {
      pendingFocusRef.current = event.currentTarget
      onMoveColumn(item.id, previousId)
    }
  }

  function moveToNextColumn(event: MouseEvent<HTMLButtonElement>): void {
    if (nextId !== undefined) {
      pendingFocusRef.current = event.currentTarget
      onMoveColumn(item.id, nextId)
    }
  }

  return (
    <div className={resize !== undefined ? TOUCH_ROW : DESKTOP_ROW}>
      <label className="flex min-w-0 items-center gap-2">
        <Checkbox
          checked={item.visible}
          disabled={disabled || !item.canHide}
          onCheckedChange={handleCheckedChange}
        />
        <span className={resize !== undefined ? 'min-w-0 wrap-anywhere' : 'truncate'}>
          {item.label}
        </span>
      </label>
      {resize !== undefined && (
        <ColumnWidthButtons item={item} disabled={disabled} resize={resize} />
      )}
      <div
        ref={moveButtonsRef}
        className={`table-column-settings-move flex shrink-0 items-center ${vertical ? 'gap-2 py-1' : ''}`}
      >
        {onTogglePin && (
          <IconButton
            aria-label={`${item.label} 열 ${item.pinned ? '고정 해제' : '고정'}`}
            size="sm"
            pressed={item.pinned}
            icon={<PinIcon filled={item.pinned} />}
            disabled={disabled || item.canPin === false}
            onClick={handleTogglePin}
          />
        )}
        <IconButton
          aria-label={`${item.label} 열 ${vertical ? '위로' : '왼쪽으로'} 이동`}
          size="sm"
          icon={<PreviousIcon className="size-icon-sm" />}
          disabled={disabled || !item.canReorder || previousId === undefined}
          onClick={moveToPreviousColumn}
        />
        <IconButton
          aria-label={`${item.label} 열 ${vertical ? '아래로' : '오른쪽으로'} 이동`}
          size="sm"
          icon={<NextIcon className="size-icon-sm" />}
          disabled={disabled || !item.canReorder || nextId === undefined}
          onClick={moveToNextColumn}
        />
      </div>
    </div>
  )
}

export function TableColumnSettings({
  items,
  mobileSheet,
  hasChanges,
  disabled = false,
  resizeTable,
  onToggleVisibility,
  onTogglePin,
  onMoveColumn,
  onReset
}: {
  items: readonly SettingItem[]
  mobileSheet?: {
    pinControl?: { label: string; checked: boolean; onToggle: () => void }
    onReset: () => void
  }
  hasChanges?: boolean
  disabled?: boolean
  resizeTable?: ColumnSettingsTable
  onTogglePin?: (id: string) => void
  onToggleVisibility: (id: string, visible: boolean) => void
  onMoveColumn: (fromId: string, toId: string) => void
  onReset?: () => void
}): React.JSX.Element {
  const touchPointer = useTouchPointer()
  const mobile = useMediaQuery('(width < 768px)', {})
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheet = mobile && mobileSheet !== undefined
  const resize = touchPointer && !sheet ? resizeTable : undefined
  const fixedItems = items.filter((item) => !item.canHide && !item.canReorder)
  const configurableItems = items.filter((item) => item.canHide || item.canReorder)

  function neighbor(item: ColumnSettingItem, index: number): string | undefined {
    const adjacent = configurableItems[index]
    if (onTogglePin && adjacent?.pinned !== item.pinned) {
      return undefined
    }

    return adjacent?.id
  }

  function openSheet(): void {
    setSheetOpen(true)
  }

  function closeSheet(): void {
    setSheetOpen(false)
  }

  const rows = configurableItems.map((item, index) => (
    <ColumnSettingRow
      key={item.id}
      vertical={sheet}
      item={item}
      previousId={neighbor(item, index - 1)}
      nextId={neighbor(item, index + 1)}
      disabled={disabled}
      resize={resize}
      onTogglePin={sheet ? undefined : onTogglePin}
      onToggleVisibility={onToggleVisibility}
      onMoveColumn={onMoveColumn}
    />
  ))

  if (sheet) {
    const { pinControl } = mobileSheet

    return (
      <>
        <Button size="sm" disabled={disabled} onClick={openSheet}>
          <SlidersIcon className="size-icon-sm" />열 설정
        </Button>
        <BottomSheet
          open={sheetOpen}
          title="열 설정"
          onOpenChange={setSheetOpen}
          footer={
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <Button disabled={disabled} onClick={mobileSheet.onReset}>
                초기화
              </Button>
              <Button variant="primary" onClick={closeSheet}>
                적용
              </Button>
            </div>
          }
        >
          <div className="grid gap-3">
            {pinControl && (
              <label className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2 text-sm font-semibold">
                {pinControl.label}
                <Switch
                  aria-label={pinControl.label}
                  checked={pinControl.checked}
                  disabled={disabled}
                  onCheckedChange={pinControl.onToggle}
                />
              </label>
            )}
            <div className="grid divide-y divide-line">{rows}</div>
          </div>
        </BottomSheet>
      </>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {hasChanges && onReset !== undefined && (
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onReset}>
          <RefreshIcon className="size-icon-sm" /> 초기화
        </Button>
      )}
      <Popover.Root>
        <Popover.Trigger
          render={
            <Button size="sm" disabled={disabled}>
              {mobileSheet && <SlidersIcon className="size-icon-sm" />}열 설정
            </Button>
          }
        />
        <Popover.Popup aria-label="열 설정">
          <div
            className={`table-column-settings grid box-border max-h-[calc(var(--available-height)-2px)] auto-rows-max overflow-y-auto p-3 max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden${resize !== undefined ? ' w-[min(336px,calc(var(--available-width)-2px))] gap-1' : ' min-w-[248px] gap-[clamp(4px,var(--available-height)-278px,8px)]'}`}
            data-touch-resize={resize !== undefined ? '' : undefined}
            data-pin-columns={onTogglePin !== undefined ? '' : undefined}
          >
            {fixedItems.map((item) => {
              const badge = item.pinned ? '고정' : '필수'

              return (
                <div key={item.id} className={resize !== undefined ? TOUCH_ROW : DESKTOP_ROW}>
                  <span className="min-w-0 font-semibold">{item.label}</span>
                  {resize !== undefined && (
                    <ColumnWidthButtons item={item} disabled={disabled} resize={resize} />
                  )}
                  <span className="shrink-0 justify-self-end text-xs text-fg-subtle">{badge}</span>
                </div>
              )
            })}
            {rows}
          </div>
        </Popover.Popup>
      </Popover.Root>
    </div>
  )
}
