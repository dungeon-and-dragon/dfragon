import gsap from 'gsap'
import { type RefObject, useEffect } from 'react'
import { wheelAction } from '#pages/weekly/heatmap-wheel'
import { MOTION_QUERY } from '#shared/lib/animations/gsap-motion'
import { WHEEL_SCROLL } from '#shared/lib/animations/motion-tokens'

export function useHeatmapWheelScroll(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = ref.current
    if (element == null) {
      return
    }

    let duration = 0
    let scroll: gsap.core.Tween | undefined
    let target: number | undefined
    let lastHeldAt: number | undefined
    const media = gsap.matchMedia()
    media.add(MOTION_QUERY, () => {
      duration = WHEEL_SCROLL.duration

      return () => {
        duration = 0
        scroll?.progress(1).kill()
      }
    })

    function handleComplete(): void {
      target = undefined
    }

    function handleWheel(event: WheelEvent): void {
      if (element == null) {
        return
      }

      const action = wheelAction({
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        from: target ?? element.scrollLeft,
        max: element.scrollWidth - element.clientWidth,
        now: event.timeStamp,
        lastHeldAt
      })
      if (action.kind === 'pass') {
        return
      }

      event.preventDefault()
      lastHeldAt = event.timeStamp
      if (action.kind === 'hold') {
        return
      }

      target = action.target
      scroll = gsap.to(element, {
        scrollLeft: action.target,
        duration,
        ease: WHEEL_SCROLL.ease,
        overwrite: true,
        onComplete: handleComplete
      })
    }

    element.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      element.removeEventListener('wheel', handleWheel)
      scroll?.kill()
      scroll = undefined
      media.revert()
    }
  }, [ref])
}
