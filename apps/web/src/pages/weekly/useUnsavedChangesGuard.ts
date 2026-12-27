import { useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect, useRef } from 'react'
import { registerPageExitConfirmation } from '#shared/lib/confirmPageExit'

const WARNING = '저장하지 않은 변경 사항이 사라질 수 있습니다. 이동하시겠습니까?'

export function useUnsavedChangesGuard(changed: boolean) {
  const bypass = useRef(false)
  const confirmDiscard = useCallback((): boolean => !changed || window.confirm(WARNING), [changed])

  function shouldBlock(): boolean {
    if (bypass.current) {
      bypass.current = false

      return false
    }

    return !confirmDiscard()
  }

  useBlocker({ shouldBlockFn: shouldBlock, disabled: !changed, enableBeforeUnload: true })
  useEffect(() => {
    if (!changed) {
      return
    }

    return registerPageExitConfirmation(confirmDiscard)
  }, [changed, confirmDiscard])

  function permitNextNavigation(): void {
    bypass.current = changed
  }

  return { confirmDiscard, permitNextNavigation }
}
