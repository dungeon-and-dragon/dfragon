import { useLayoutEffect, useRef } from 'react'

export function useLockedViewportHeight() {
  const frameRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = frameRef.current
    const probe = probeRef.current
    if (frame === null || probe === null) {
      return
    }

    let width = window.innerWidth

    const measure = (): void => {
      width = window.innerWidth
      const height = probe.getBoundingClientRect().height
      if (height > 0) {
        frame.style.setProperty('--recap-viewport-height', `${height}px`)
      }
    }

    function handleResize(): void {
      if (width !== window.innerWidth) {
        measure()
      }
    }

    measure()
    window.addEventListener('resize', handleResize)
    const orientation = window.screen.orientation
    window.addEventListener('orientationchange', measure)
    orientation?.addEventListener('change', measure)

    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', measure)
      orientation?.removeEventListener('change', measure)
    }
  }, [])

  return { frameRef, probeRef }
}
