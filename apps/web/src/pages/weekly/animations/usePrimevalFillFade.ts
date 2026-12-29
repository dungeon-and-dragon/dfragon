import type { RefObject } from 'react'
import { FILL_FADE, FILL_GROW } from '#shared/lib/animations/motion-tokens'
import { fillWidth, useTweenedStyle } from './gsap-motion'

export function usePrimevalFillFade(
  ref: RefObject<HTMLElement | null>,
  progress: number,
  visible: boolean
): void {
  useTweenedStyle(ref, 'width', fillWidth(progress), FILL_GROW)
  useTweenedStyle(ref, 'opacity', visible ? 1 : 0, FILL_FADE)
}
