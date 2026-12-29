import gsap from 'gsap'
import { type RefObject, useLayoutEffect } from 'react'
import { finishOnReduce, useMotionAllowed } from '#shared/lib/animations/gsap-motion'
import { CHART_EASE, LINEAR_EASE, type Reveal } from '#shared/lib/animations/motion-tokens'

const HIDDEN = 'inset(0% 100% 0% 0%)'
const SHOWN = 'inset(0% 0% 0% 0%)'

export function useChartReveal(chartRef: RefObject<HTMLElement | null>, reveal: Reveal): void {
  const preference = useMotionAllowed()

  useLayoutEffect(() => {
    const chart = chartRef.current

    if (chart == null || !preference.current.allowed) {
      return
    }

    const timeline = gsap.timeline()
    const parts = [...chart.querySelectorAll('[data-chart-reveal]')]
    for (const [index, part] of parts.entries()) {
      timeline.fromTo(
        part,
        { clipPath: HIDDEN },
        { clipPath: SHOWN, duration: reveal.seconds, ease: CHART_EASE, clearProps: 'clipPath' },
        index * reveal.stagger
      )
    }

    const ends = chart.querySelectorAll('[data-chart-end]')
    if (ends.length > 0) {
      timeline.from(
        ends,
        {
          autoAlpha: 0,
          duration: reveal.endSeconds,
          ease: LINEAR_EASE,
          clearProps: 'opacity,visibility'
        },
        reveal.seconds + Math.max(parts.length - 1, 0) * reveal.stagger
      )
    }

    // StrictMode가 effect를 한 번 더 돌릴 때 중간값이 남지 않도록 끝 상태로 보낸다.

    return finishOnReduce(preference, () => {
      timeline.progress(1).kill()
    })
  }, [chartRef, reveal, preference])
}
