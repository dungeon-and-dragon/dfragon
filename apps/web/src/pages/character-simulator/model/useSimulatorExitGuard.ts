import { useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect } from 'react'
import { registerPageExitConfirmation } from '#shared/lib/confirmPageExit'

const EXIT_WARNING = '저장하지 않은 변경 사항이 사라질 수 있습니다. 이동하시겠습니까?'

export function useSimulatorExitGuard(dirty: boolean, skillRates: boolean) {
  const confirmExit = useCallback(() => !dirty || window.confirm(EXIT_WARNING), [dirty])
  const blocker = useBlocker({
    disabled: !dirty,
    shouldBlockFn: () => (skillRates ? !confirmExit() : dirty),
    withResolver: !skillRates,
    enableBeforeUnload: dirty
  })
  useEffect(() => {
    if (dirty) {
      return registerPageExitConfirmation(confirmExit)
    }

    return undefined
  }, [dirty, confirmExit])

  return blocker
}
