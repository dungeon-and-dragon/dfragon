import gsap from 'gsap'
import { type RefObject, useLayoutEffect, useRef } from 'react'
import type { Motion } from '#shared/lib/animations/motion-tokens'
import { finishOnReduce, useMotionAllowed } from '#shared/lib/animations/gsap-motion'

export function fillWidth(progress: number): string {
  return `${progress * 100}%`
}

// React가 이 속성을 inline style로 다시 쓰면 tween 중간값이 덮이므로 GSAP만 쓴다. 처음 값은 움직이지 않고 바로 둔다.
export function useTweenedStyle(
  ref: RefObject<HTMLElement | null>,
  property: 'width' | 'opacity',
  value: string | number,
  motion: Motion
): void {
  const preference = useMotionAllowed()
  const placedRef = useRef(false)

  useLayoutEffect(() => {
    const element = ref.current
    if (element == null) {
      return
    }

    const state = preference.current

    if (!placedRef.current || !state.allowed) {
      placedRef.current = true
      gsap.set(element, { [property]: value })

      return
    }

    const tween = gsap.to(element, {
      [property]: value,
      duration: motion.seconds,
      ease: motion.ease
    })

    return finishOnReduce(
      preference,
      () => {
        tween.progress(1).kill()
      },
      () => {
        tween.kill()
      }
    )
  }, [ref, property, value, motion, preference])
}
