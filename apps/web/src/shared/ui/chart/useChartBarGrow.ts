import { numberFormatter } from '@dfragon/lib/number-format'
import gsap from 'gsap'
import { type RefObject, useLayoutEffect } from 'react'
import { finishOnReduce, useMotionAllowed } from '#shared/lib/animations/gsap-motion'
import {
  type BarGrow,
  barStagger,
  CHART_EASE,
  COUNT_FADE_SECONDS,
  LINEAR_EASE,
  MARK_FADE_SECONDS,
  NAME_ENTER_SECONDS
} from '#shared/lib/animations/motion-tokens'

const NAME_ENTER_OFFSET = -6

const integer = numberFormatter({ maximumFractionDigits: 0 })

function countUp(timeline: gsap.core.Timeline, count: HTMLElement, at: number, seconds: number) {
  const finalText = count.textContent
  const target = Number(count.dataset.chartCount)
  const shown = { value: 0 }
  timeline.to(
    shown,
    {
      value: target,
      duration: seconds,
      ease: CHART_EASE,
      onUpdate() {
        count.textContent = this.progress() === 1 ? finalText : integer.format(shown.value)
      }
    },
    at
  )
  timeline.from(
    count,
    {
      autoAlpha: 0,
      duration: COUNT_FADE_SECONDS,
      ease: LINEAR_EASE,
      clearProps: 'opacity,visibility'
    },
    at
  )
}

// 차트를 처음 그릴 때 한 번만 재생한다. 끝난 뒤 값이 바뀌면 React가 쓴 새 길이와 숫자가 바로 보인다.
// 막대는 길이를 CSS 변수로 넘겨 inline 길이가 비어 있으므로, 잰 길이까지 자란 뒤 inline 값을 지워 % 길이로 돌려놓는다.
export function useChartBarGrow(chartRef: RefObject<HTMLElement | null>, grow: BarGrow): void {
  const preference = useMotionAllowed()

  useLayoutEffect(() => {
    const chart = chartRef.current

    if (chart == null || !preference.current.allowed) {
      return
    }

    const timeline = gsap.timeline()
    const items = [...chart.querySelectorAll('[data-chart-item]')]
    // 항목이 많아도 마지막 막대가 늦게 시작하지 않도록 항목 사이 간격을 줄여 전체 시작 차이를 한도 안에 둔다.
    const stagger = barStagger(grow, items.length)

    for (const [index, item] of items.entries()) {
      const at = index * stagger
      const mark = item.querySelector<HTMLElement>('[data-chart-mark]')
      if (mark != null) {
        const finalSize = mark.dataset.chartGrowTo ?? getComputedStyle(mark)[grow.property]
        timeline.fromTo(
          mark,
          { [grow.property]: 0 },
          {
            [grow.property]: finalSize,
            duration: grow.seconds,
            ease: CHART_EASE,
            clearProps: grow.property
          },
          at
        )
        timeline.from(
          mark,
          {
            autoAlpha: 0,
            duration: MARK_FADE_SECONDS,
            ease: LINEAR_EASE,
            clearProps: 'opacity,visibility'
          },
          at
        )
      }

      const name = item.querySelector('[data-chart-name]')
      if (name != null) {
        timeline.from(
          name,
          {
            autoAlpha: 0,
            x: NAME_ENTER_OFFSET,
            duration: NAME_ENTER_SECONDS,
            ease: CHART_EASE,
            clearProps: 'opacity,visibility,transform'
          },
          at
        )
      }

      const count = item.querySelector<HTMLElement>('[data-chart-count]')
      if (count != null) {
        countUp(timeline, count, at, grow.seconds)
      }
    }

    // StrictMode가 effect를 한 번 더 돌릴 때 중간값이 남으면 다음 진입이 0에서 0으로 자라므로 끝 상태로 보낸다.

    return finishOnReduce(preference, () => {
      timeline.progress(1).kill()
    })
  }, [chartRef, grow, preference])
}
