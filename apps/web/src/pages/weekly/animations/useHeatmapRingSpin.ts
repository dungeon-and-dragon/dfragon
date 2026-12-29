import gsap from 'gsap'
import { type RefObject, useEffect } from 'react'
import { MOTION_QUERY } from '#shared/lib/animations/gsap-motion'
import { RING_TURN } from '#shared/lib/animations/motion-tokens'

export function useHeatmapRingSpin(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const element = ref.current
    if (!enabled || element == null) {
      return
    }

    const media = gsap.matchMedia()
    media.add(MOTION_QUERY, () => {
      gsap.fromTo(
        element,
        { '--heatmap-ring-angle': 0 },
        { '--heatmap-ring-angle': 360, ...RING_TURN, repeat: -1 }
      )

      return () => {
        element.style.removeProperty('--heatmap-ring-angle')
      }
    })

    return () => media.revert()
  }, [ref, enabled])
}
