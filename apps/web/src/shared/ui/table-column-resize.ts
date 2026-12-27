import type { DataTableResult } from '@dfragon/ui'
import { type DragEvent, useCallback, useRef, useSyncExternalStore } from 'react'

const TOUCH_POINTER = '(pointer: coarse)'

function hasTouchPointer(): boolean {
  return window.matchMedia?.(TOUCH_POINTER).matches === true
}

function subscribeToTouchPointer(onChange: () => void): () => void {
  const query = window.matchMedia?.(TOUCH_POINTER)
  query?.addEventListener('change', onChange)

  return () => query?.removeEventListener('change', onChange)
}

export function useTouchPointer(): boolean {
  return useSyncExternalStore(subscribeToTouchPointer, hasTouchPointer, () => false)
}

export function preventTouchHeaderDrag(event: DragEvent): void {
  if (event.target instanceof Element && event.target.closest('thead') && hasTouchPointer()) {
    event.preventDefault()
    event.stopPropagation()
  }
}

export type ColumnSettingsTable = {
  table: Pick<DataTableResult, 'getColumn' | 'visibleColumns' | 'columnSizing'>
  getHeader: (index: number) => HTMLTableCellElement | undefined
}

export function useTableColumnSettingsViewport() {
  const viewportRef = useRef<HTMLDivElement>(null)
  const getHeader = useCallback(
    (index: number) => viewportRef.current?.querySelector('table')?.tHead?.rows[0]?.cells[index],
    []
  )

  return { viewportRef, getHeader }
}
