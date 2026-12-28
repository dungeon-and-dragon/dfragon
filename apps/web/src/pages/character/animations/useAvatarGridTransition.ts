import gsap from 'gsap'
import { useLayoutEffect, useRef } from 'react'
import { useMotionAllowed } from '#shared/lib/animations/gsap-motion'

export function useAvatarGridTransition(showOptions: boolean) {
  const grid = useRef<HTMLUListElement>(null)
  const previousRows = useRef('')
  const motion = useMotionAllowed()

  function captureRows(): void {
    if (grid.current && motion.current) {
      previousRows.current = getComputedStyle(grid.current).gridTemplateRows
    }
  }

  useLayoutEffect(() => {
    const element = grid.current
    const from = previousRows.current
    previousRows.current = ''
    if (!element || !from || !motion.current) {
      return
    }

    const to = getComputedStyle(element).gridTemplateRows
    const context = gsap.context(() => {
      gsap.fromTo(
        element,
        { gridTemplateRows: from },
        {
          gridTemplateRows: to,
          duration: 0.32,
          ease: 'power3.out',
          clearProps: 'gridTemplateRows'
        }
      )
      gsap.fromTo(
        ':scope > li > *',
        { opacity: 0, y: showOptions ? 5 : -5 },
        {
          opacity: 1,
          y: 0,
          duration: 0.23,
          ease: 'power2.out',
          clearProps: 'opacity,transform'
        }
      )
    }, element)

    return () => context.revert()
  }, [showOptions, motion])

  return { grid, captureRows }
}
