import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { type Ref, type RefObject, useCallback, useRef } from 'react'

gsap.registerPlugin(CustomEase)

const MOTION_QUERY = '(prefers-reduced-motion: no-preference)'
const SHEET_EASE = CustomEase.create('bottom-sheet', '0.2,0,0.4,1')
const MOVEMENT = '--drawer-swipe-movement-y'

type SheetMode = 'drawer' | 'select'

type SheetMotion = {
  needsCloseRequest(): boolean
  retainOnClose(): boolean
  startDrag(): number
  moveDrag(offset: number): void
  endDrag(): void
  dispose(): void
}

function createSheetMotion(
  panel: HTMLDivElement,
  backdrop: HTMLDivElement | null,
  mode: SheetMode,
  onExit: () => void
): SheetMotion {
  const view = panel.ownerDocument.defaultView ?? window
  const originalTranslate = panel.style.translate
  const originalOpacity = backdrop?.style.opacity ?? ''
  const position = { percent: 100 }
  let tween: gsap.core.Tween | undefined
  let motionAllowed = false
  let retained = false
  let active = false
  let open = false
  let nativeSwiping = false
  let dragHeight = 1
  let nativePercent = 0

  function drawBackdrop(percent: number) {
    if (backdrop) {
      backdrop.style.opacity = String(1 - gsap.utils.clamp(0, 100, percent) / 100)
    }
  }

  function draw() {
    panel.style.translate = `0px ${position.percent}%`
    drawBackdrop(position.percent)
  }

  function clear() {
    panel.style.translate = originalTranslate
    if (backdrop) {
      backdrop.style.opacity = originalOpacity
    }
  }

  function finish() {
    tween?.kill()
    position.percent = open ? 0 : 100
    if (active) {
      draw()
    } else {
      clear()
    }

    if (!open && retained) {
      retained = false
      onExit()
    }
  }

  function play() {
    tween?.kill()
    const time = view.getComputedStyle(panel).getPropertyValue('--duration-state').trim()
    const duration = Number.parseFloat(time) / (time.endsWith('ms') ? 1000 : 1)
    if (!active || !motionAllowed || !(duration > 0)) {
      finish()

      return
    }

    draw()
    tween = gsap.to(position, {
      percent: open ? 0 : 100,
      duration,
      ease: SHEET_EASE,
      onUpdate: draw,
      onComplete: finish
    })
  }

  function sync() {
    const nextOpen = panel.hasAttribute('data-open')
    const swiping =
      mode === 'drawer' &&
      nextOpen &&
      (backdrop?.hasAttribute('data-swiping') || panel.hasAttribute('data-swiping'))
    if (swiping) {
      if (!nativeSwiping) {
        tween?.kill()
        dragHeight = Math.max(1, panel.offsetHeight)
      }

      nativeSwiping = true
      const offset = Number.parseFloat(panel.style.getPropertyValue(MOVEMENT)) || 0
      nativePercent = (offset / dragHeight) * 100
      drawBackdrop(position.percent + nativePercent)

      return
    }

    const released = nativeSwiping
    if (released) {
      // Base UI가 스와이프를 끝내며 transform을 비우므로 마지막 위치를 이어받는다.
      nativeSwiping = false
      position.percent += nativePercent
    }

    if (nextOpen !== open || released) {
      open = nextOpen
      if (nextOpen) {
        retained = false
      }

      play()
    }
  }

  function updateLayout() {
    const wasActive = active
    active =
      mode === 'drawer' ||
      view.getComputedStyle(panel).getPropertyValue('--bottom-sheet-active').trim() === '1'

    if (active !== wasActive) {
      finish()
    }
  }

  updateLayout()
  const media = typeof view.matchMedia === 'function' ? gsap.matchMedia() : undefined
  media?.add(MOTION_QUERY, () => {
    motionAllowed = true

    return () => {
      motionAllowed = false
      finish()
    }
  })

  sync()
  const observer = new MutationObserver(sync)
  observer.observe(panel, {
    attributes: true,
    attributeFilter: mode === 'drawer' ? ['data-open', 'data-swiping', 'style'] : ['data-open']
  })
  if (mode === 'drawer' && backdrop) {
    observer.observe(backdrop, { attributes: true, attributeFilter: ['data-swiping'] })
  }

  if (mode === 'select') {
    view.addEventListener('resize', updateLayout)
  }

  return {
    needsCloseRequest() {
      return active && motionAllowed && !retained
    },
    retainOnClose() {
      retained = active && motionAllowed

      return retained
    },
    startDrag() {
      tween?.kill()
      dragHeight = Math.max(1, panel.offsetHeight)

      return (position.percent / 100) * dragHeight
    },
    moveDrag(offset) {
      position.percent = (offset / dragHeight) * 100
      draw()
    },
    endDrag: play,
    dispose() {
      observer.disconnect()
      view.removeEventListener('resize', updateLayout)
      retained = false
      media?.revert()
      tween?.kill()
      clear()
    }
  }
}

export function useBottomSheetMotion(
  mode: SheetMode | undefined,
  actions: RefObject<{ unmount(): void } | null>,
  externalRef?: Ref<HTMLDivElement>,
  registeredMotion?: RefObject<SheetMotion | null>
) {
  const localMotion = useRef<SheetMotion>(null)
  const motion = registeredMotion ?? localMotion
  const backdrop = useRef<HTMLDivElement>(null)
  const panel = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) {
        return
      }

      const current =
        mode && createSheetMotion(element, backdrop.current, mode, () => actions.current?.unmount())
      motion.current = current ?? null
      const disposeRef = typeof externalRef === 'function' ? externalRef(element) : undefined
      if (externalRef && typeof externalRef !== 'function') {
        externalRef.current = element
      }

      return () => {
        current?.dispose()
        motion.current = null
        if (typeof disposeRef === 'function') {
          disposeRef()
        } else if (typeof externalRef === 'function') {
          externalRef(null)
        } else if (externalRef) {
          externalRef.current = null
        }
      }
    },
    [actions, externalRef, mode, motion]
  )

  return { panel, backdrop, motion }
}

export type BottomSheetMotionRef = ReturnType<typeof useBottomSheetMotion>['motion']
