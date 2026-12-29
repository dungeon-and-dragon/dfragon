import gsap from 'gsap'
import { useLayoutEffect, useRef } from 'react'
import { cubicBezier, useMotionAllowed } from '#shared/lib/animations/gsap-motion'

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

    const style = getComputedStyle(element)
    const to = style.gridTemplateRows
    const time = style.getPropertyValue('--duration-state').trim()
    const duration = Number.parseFloat(time) / (time.endsWith('ms') ? 1000 : 1)
    const curve = style.getPropertyValue('--ease-standard').trim()
    const ease = cubicBezier('avatar-grid', curve.slice('cubic-bezier('.length, -1))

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

    return () => context.revert()
  }, [showOptions, motion])

  return { grid, captureRows }
}
