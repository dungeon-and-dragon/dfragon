import gsap from 'gsap'
import { type RefObject, useLayoutEffect } from 'react'
import { finishOnReduce, useMotionAllowed } from '#shared/lib/animations/gsap-motion'
import { barStagger, CHART_EASE, COLUMN_BAR_GROW } from '#shared/lib/animations/motion-tokens'

// SVG 막대는 CSS 높이가 없으므로 바닥을 기준으로 세로 배율을 키운다. 세로 막대와 같은 시간과 간격을 쓴다.
export function useChartSvgBarGrow(chartRef: RefObject<HTMLElement | null>): void {
  const preference = useMotionAllowed()

  useLayoutEffect(() => {
    const chart = chartRef.current

    if (chart == null || !preference.current.allowed) {
      return
    }

    const timeline = gsap.timeline()
    const bars = chart.querySelectorAll('[data-chart-bar]')
    const stagger = barStagger(COLUMN_BAR_GROW, bars.length)

    for (const [index, bar] of bars.entries()) {
      // 기준점을 끝값에만 두면 GSAP가 scaleY 0인 상태에서 기준점 이동을 메우는 이동값을 더해, 막대가 자라는 동안
      // 차트 위로 올라가 있다가 clearProps 때 제자리로 돌아온다. 시작값에도 같은 기준점을 둔다.
      timeline.fromTo(
        bar,
        { scaleY: 0, transformOrigin: '50% 100%' },
        {
          scaleY: 1,
          transformOrigin: '50% 100%',
          duration: COLUMN_BAR_GROW.seconds,
          ease: CHART_EASE,
          clearProps: 'transform'
        },
        index * stagger
      )
    }

    return finishOnReduce(preference, () => {
      timeline.progress(1).kill()
    })
  }, [chartRef, preference])
}
