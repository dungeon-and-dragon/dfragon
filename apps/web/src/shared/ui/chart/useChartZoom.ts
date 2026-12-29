import gsap from 'gsap'
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { finishOnReduce, useMotionAllowed } from '#shared/lib/animations/gsap-motion'
import { CHART_EASE, ZOOM_SECONDS } from '#shared/lib/animations/motion-tokens'
import { type AxisMap, axisRewind } from './chart-geometry'

type ChartFrame = Readonly<{ x: AxisMap; y: AxisMap }>

// 축 범위가 바뀌면 React가 새 범위로 그린 뒤, 옛 범위의 자리와 크기로 되돌린 곳에서 새 자리로 늘어난다.
// 틀은 폭 변화와 값 갱신에도 바뀌므로 playKey가 바뀔 때만 재생하고, 옛 틀은 그릴 때마다 새로 적어 둔다.
export function useChartZoom(
  chartRef: RefObject<HTMLElement | null>,
  playKey: string,
  frame: ChartFrame
): void {
  const preference = useMotionAllowed()
  const previous = useRef(frame)

  // biome-ignore lint/correctness/useExhaustiveDependencies: 틀은 폭 변화에도 바뀌므로 playKey가 바뀐 때만 재생한다.
  useLayoutEffect(() => {
    const chart = chartRef.current
    const x = axisRewind(previous.current.x, frame.x)
    const y = axisRewind(previous.current.y, frame.y)
    const still = x.scale === 1 && x.shift === 0 && y.scale === 1 && y.shift === 0

    if (chart == null || !preference.current.allowed || still) {
      return
    }

    const settle = { duration: ZOOM_SECONDS, ease: CHART_EASE, clearProps: 'transform' }
    const stretched = [...chart.querySelectorAll<SVGElement>('[data-chart-zoom]')].map((element) =>
      gsap.fromTo(
        element,
        { x: x.shift, y: y.shift, scaleX: x.scale, scaleY: y.scale, svgOrigin: '0 0' },
        { x: 0, y: 0, scaleX: 1, scaleY: 1, ...settle }
      )
    )

    const moved = [...chart.querySelectorAll<SVGElement>('[data-chart-zoom-x]')].map((element) => {
      const atX = Number(element.dataset.chartZoomX)
      const atY = Number(element.dataset.chartZoomY ?? 0)
      const fromX = atX * x.scale + x.shift - atX
      const fromY = element.dataset.chartZoomY == null ? 0 : atY * y.scale + y.shift - atY

      return gsap.fromTo(element, { x: fromX, y: fromY }, { x: 0, y: 0, ...settle })
    })

    const tweens = [...stretched, ...moved]

    return finishOnReduce(preference, () => {
      for (const tween of tweens) {
        tween.progress(1).kill()
      }
    })
  }, [chartRef, playKey, preference])

  useLayoutEffect(() => {
    previous.current = frame
  })
}
