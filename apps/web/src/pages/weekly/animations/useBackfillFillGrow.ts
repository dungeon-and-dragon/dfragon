import type { RefObject } from 'react'
import { FILL_GROW } from '#shared/lib/animations/motion-tokens'
import { fillWidth, useTweenedStyle } from './gsap-motion'

export function useBackfillFillGrow(ref: RefObject<HTMLElement | null>, progress: number): void {
  useTweenedStyle(ref, 'width', fillWidth(progress), FILL_GROW)
}
