import { type RefObject, useLayoutEffect, useRef, useState } from 'react'
import type { BottomSheetMotionRef } from './use-bottom-sheet-motion'

export function useBottomSheetClose(
  open: boolean | undefined,
  actions: RefObject<{ close(): void } | null>,
  motion: BottomSheetMotionRef
) {
  const [lastOpen, setLastOpen] = useState(open)
  const closingFromProp = useRef(false)
  if (open && !lastOpen) {
    setLastOpen(true)
  }

  useLayoutEffect(() => {
    if (open === false && lastOpen) {
      // open prop으로 닫으면 Base UI가 onOpenChange를 부르지 않는다.
      // 열린 상태에서 닫기를 요청해 GSAP 전환 끝까지 패널과 포커스를 유지한다.
      if (motion.current?.needsCloseRequest()) {
        closingFromProp.current = true
        try {
          actions.current?.close()
        } finally {
          closingFromProp.current = false
        }
      }
      setLastOpen(false)
    }
  }, [actions, lastOpen, motion, open])

  const popupOpen = open || lastOpen

  return { popupOpen, closingFromProp }
}
