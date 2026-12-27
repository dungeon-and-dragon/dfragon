import { type FocusEvent, type KeyboardEvent, type RefObject, useState } from 'react'

export function useSearchHistoryPopup(
  input: RefObject<HTMLInputElement | null>,
  popup: RefObject<HTMLDivElement | null>
) {
  const [open, setOpen] = useState(false)

  function onInputFocus(event: FocusEvent<HTMLInputElement>): void {
    const fromList =
      event.relatedTarget instanceof Node && popup.current?.contains(event.relatedTarget)
    if (!fromList) {
      setOpen(true)
    }
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing || popup.current === null) {
      return
    }

    if (event.key === 'Escape') {
      setOpen(false)
    }

    if (event.key === 'ArrowDown') {
      const first = popup.current.querySelector<HTMLElement>('a, [data-search-history-item]')
      if (first !== null) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  function focusAndOpen(): void {
    input.current?.focus()
    setOpen(true)
  }

  function close(): void {
    setOpen(false)
  }

  return { open, onInputFocus, onInputKeyDown, focusAndOpen, close }
}
