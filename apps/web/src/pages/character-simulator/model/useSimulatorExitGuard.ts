import { useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect } from 'react'
import { registerPageExitConfirmation } from '#shared/lib/confirmPageExit'

const EXIT_WARNING = '저장하지 않은 변경 사항이 사라질 수 있습니다. 이동하시겠습니까?'
const PRESET_WARNING = '편집 중인 내용이 모두 사라집니다. 프리셋을 불러올까요?'

export function useSimulatorExitGuard(dirty: boolean) {
  const confirmExit = useCallback(() => !dirty || window.confirm(EXIT_WARNING), [dirty])
  useBlocker({
    disabled: !dirty,
    shouldBlockFn: () => !confirmExit(),
    enableBeforeUnload: dirty
  })
  useEffect(() => {
    if (dirty) {
      return registerPageExitConfirmation(confirmExit)
    }

    return undefined
  }, [dirty, confirmExit])

  return () => !dirty || window.confirm(PRESET_WARNING)
}
