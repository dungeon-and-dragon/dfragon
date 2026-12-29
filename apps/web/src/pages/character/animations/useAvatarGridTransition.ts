import gsap from 'gsap'
import { useLayoutEffect, useRef } from 'react'
import { cssMotion } from '#shared/lib/animations/motion-tokens'
import { finishOnReduce, useMotionAllowed } from '#shared/lib/animations/gsap-motion'

export function useAvatarGridTransition(showOptions: boolean) {
  const grid = useRef<HTMLUListElement>(null)
  const previousRows = useRef('')
  const motion = useMotionAllowed()

  function captureRows(): void {
    if (grid.current && motion.current.allowed) {
      previousRows.current = getComputedStyle(grid.current).gridTemplateRows
    }
  }

  useLayoutEffect(() => {
    const element = grid.current
    const from = previousRows.current
    previousRows.current = ''

    if (!element || !from || !motion.current.allowed) {
      return
    }

    const style = getComputedStyle(element)
    const to = style.gridTemplateRows
    const { seconds: duration, ease } = cssMotion(style, 'state')

    const context = gsap.context(() => {
      gsap.fromTo(
        element,
        { gridTemplateRows: from },
        {
          gridTemplateRows: to,
          duration,
          ease,
          clearProps: 'gridTemplateRows'
        }
      )
      gsap.fromTo(
        ':scope > li > *',
        { opacity: 0, y: showOptions ? 5 : -5 },
        {
          opacity: 1,
          y: 0,
          duration,
          ease,
          clearProps: 'opacity,transform'
        }
      )
    }, element)

    return finishOnReduce(motion, () => context.revert())
  }, [showOptions, motion])

  return { grid, captureRows }
}
