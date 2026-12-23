const CONFIRM_PAGE_EXIT = 'dfragon:confirm-page-exit'

export function confirmPageExit(): boolean {
  return window.dispatchEvent(new Event(CONFIRM_PAGE_EXIT, { cancelable: true }))
}

export function registerPageExitConfirmation(confirm: () => boolean): () => void {
  function check(event: Event): void {
    if (!confirm()) {
      event.preventDefault()
    }
  }
  window.addEventListener(CONFIRM_PAGE_EXIT, check)

  return () => window.removeEventListener(CONFIRM_PAGE_EXIT, check)
}
