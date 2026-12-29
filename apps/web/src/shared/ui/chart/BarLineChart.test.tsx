// @vitest-environment jsdom
import gsap from 'gsap'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockMotionPreference } from '#testing/test-support/motion-preference'
import { BarLineChart } from './BarLineChart'
import type { LineSeries } from './LineChart'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

async function render(element: React.JSX.Element): Promise<void> {
  await act(async () => root.render(element))
}

const integer = new Intl.NumberFormat('ko-KR')

function formatNumber(value: number): string {
  return integer.format(value)
}

function formatPercent(value: number): string {
  return `${value}%`
}

const weeks = ['1주차', '2주차', '3주차', '4주차'].map((title, index) => ({
  key: `week-${index}`,
  title,
  tick: index % 2 === 0 ? title : null
}))

function series(index: number, values: readonly (number | null)[]): LineSeries {
  return { key: `series-${index}`, name: `컨텐츠${index}`, color: `#00000${index}`, values }
}

function legendNames(): string[] {
  return [...container.querySelectorAll('ul li')]
    .filter((item) => item.querySelector('i') != null)
    .map((item) => item.textContent ?? '')
}

describe('BarLineChart', () => {
  const bars = [
    { key: 'again', name: '다시 클리어', color: '#000001', values: [0, 20, 30, 40] },
    { key: 'first', name: '첫 클리어', color: '#000002', values: [10, 5, 0, 8] }
  ]
  const line = series(3, [1, 2, 3, null])
  const formats = {
    barTick: formatNumber,
    barValue: formatNumber,
    lineTick: formatPercent,
    lineValue: formatPercent
  }

  it.each([
    [3, 0.044],
    [41, 0.4]
  ])('SVG 막대 %i개가 차례로 자라다가 모션을 줄이면 바로 끝난다', async (count, lastStart) => {
    const setReducedMotion = mockMotionPreference()
    const x = Array.from({ length: count }, (_, index) => {
      const key = String(index)
      const title = String(index)

      return { key, title, tick: null }
    })

    const values = x.map(() => 10)

    await render(
      <BarLineChart
        label="주차별 클리어"
        x={x}
        bars={[{ ...bars[0]!, values }]}
        layout="stack"
        formats={formats}
      />
    )

    const marks = [...container.querySelectorAll<SVGElement>('[data-chart-bar]')]
    expect(marks).toHaveLength(count)
    const [first] = gsap.getTweensOf(marks[0]!)
    const [last] = gsap.getTweensOf(marks[count - 1]!)
    expect(first?.startTime()).toBe(0)
    expect(last?.startTime()).toBeCloseTo(lastStart, 6)
    expect(last?.duration()).toBe(0.6)
    first?.parent?.pause(0.2)
    const scale = Number(gsap.getProperty(marks[0]!, 'scaleY'))
    expect(scale).toBeLessThan(1)

    setReducedMotion(true)
    expect(gsap.getTweensOf(marks)).toHaveLength(0)

    for (const mark of marks) {
      expect(mark.style.transform).toBe('')
      expect(mark.getAttribute('transform')).toBeNull()
    }

    setReducedMotion(false)
    expect(gsap.getTweensOf(marks)).toHaveLength(0)
  })

  it('범례를 누르면 그 계열 조각을 빼고 마지막 남은 막대 계열은 끄지 않는다', async () => {
    await render(
      <BarLineChart label="주차별 클리어" x={weeks} bars={bars} layout="stack" formats={formats} />
    )

    const pieceCount = () => container.querySelectorAll('[data-chart-bar] rect').length
    const [again, first] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]
    expect(pieceCount()).toBe(6)

    await act(async () => again!.click())
    expect(pieceCount()).toBe(3)
    expect(again!.getAttribute('aria-pressed')).toBe('false')

    await act(async () => first!.click())
    expect(pieceCount()).toBe(3)
    expect(first!.getAttribute('aria-pressed')).toBe('true')

    await act(async () => again!.click())
    expect(pieceCount()).toBe(6)
  })

  it('합으로 정렬하면 켜 둔 계열의 합이 큰 칸부터 두고 범례로 끄면 다시 정렬해 값이 없는 끝 칸을 뺀다', async () => {
    const named = weeks.map((week) => ({ ...week, tick: week.title }))
    await render(
      <BarLineChart
        label="주차별 클리어"
        x={named}
        bars={bars}
        layout="stack"
        formats={formats}
        sortByTotal
      />
    )

    const ticks = () =>
      [...container.querySelectorAll('svg text[text-anchor="middle"]')].map(
        (tick) => tick.textContent
      )
    expect(ticks()).toEqual(['4주차', '3주차', '2주차', '1주차'])

    const [again] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]
    await act(async () => again!.click())
    expect(ticks()).toEqual(['1주차', '4주차', '2주차'])
  })

  it('비율을 켜면 툴팁에 켜 둔 계열 합 대비 비율을 붙이고 끈 계열은 합에서 뺀다', async () => {
    await render(
      <BarLineChart
        label="주차별 클리어"
        x={weeks}
        bars={bars}
        layout="stack"
        formats={formats}
        barShares
      />
    )

    const hoverWeek = async (index: number) => {
      const hit = container.querySelectorAll('[role="group"] li')[index]!
      await act(async () => {
        hit.dispatchEvent(
          new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })
        )
      })
    }

    const rows = () =>
      [...container.querySelectorAll('[role="group"] > span .tooltip-card-row')]
        .filter((row) => row.querySelector('i') != null)
        .map((row) => [...row.querySelectorAll('span')].map((cell) => cell.textContent))

    await hoverWeek(1)
    expect(rows()).toEqual([
      ['다시 클리어', '20', '80.0%'],
      ['첫 클리어', '5', '20.0%']
    ])

    const [again] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]
    await act(async () => again!.click())
    await hoverWeek(1)
    expect(rows()).toEqual([['첫 클리어', '5', '100.0%']])
  })

  it('범례에서 선을 끄면 선과 오른쪽 축을 빼고, 막대가 하나만 남아도 선은 다시 켤 수 있다', async () => {
    await render(
      <BarLineChart
        label="주차별 클리어"
        x={weeks}
        bars={bars}
        layout="stack"
        line={line}
        formats={formats}
      />
    )

    const lineCount = () => container.querySelectorAll('[data-chart-reveal] path').length
    const axisTexts = () => [...container.querySelectorAll('text')].map((text) => text.textContent)
    const [again, , lineToggle] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]

    expect(lineCount()).toBe(1)
    expect(axisTexts()).toContain('3%')

    await act(async () => lineToggle!.click())
    await act(async () => again!.click())

    expect(again!.getAttribute('aria-pressed')).toBe('false')
    expect(container.querySelectorAll('[data-chart-bar] rect')).toHaveLength(3)
    expect(lineCount()).toBe(0)
    expect(axisTexts()).not.toContain('3%')
    expect(legendNames()).toEqual(['다시 클리어', '첫 클리어', '컨텐츠3'])

    await act(async () => lineToggle!.click())

    expect(lineCount()).toBe(1)
  })

  it('계열을 끄면 남은 계열에 값이 있는 첫 칸부터 마지막 칸까지만 그린다', async () => {
    await render(
      <BarLineChart
        label="주차별 클리어"
        x={weeks.map((week) => ({ ...week, tick: week.title }))}
        bars={[
          { key: 'again', name: '다시 클리어', color: '#000001', values: [0, 20, 30, 0] },
          { key: 'first', name: '첫 클리어', color: '#000002', values: [10, 5, 0, 8] }
        ]}
        layout="stack"
        formats={formats}
      />
    )

    const weekTicks = () =>
      [...container.querySelectorAll('text')]
        .map((text) => text.textContent ?? '')
        .filter((text) => text.endsWith('주차'))
    const [, first] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]

    expect(weekTicks()).toEqual(['1주차', '2주차', '3주차', '4주차'])

    await act(async () => first!.click())

    expect(weekTicks()).toEqual(['2주차', '3주차'])

    await act(async () => first!.click())

    expect(weekTicks()).toEqual(['1주차', '2주차', '3주차', '4주차'])
  })

  it('쌓은 막대는 칸마다 값이 있는 조각만 그리고 고른 칸에 면을 깐다', async () => {
    await render(
      <BarLineChart
        label="주차별 클리어"
        x={weeks}
        bars={bars}
        layout="stack"
        line={line}
        selectedKey="week-3"
        formats={formats}
      />
    )

    const pieceCounts = [...container.querySelectorAll('[data-chart-bar]')].map(
      (bar) => bar.querySelectorAll('rect').length
    )

    expect(pieceCounts).toEqual([1, 2, 1, 2])
    const [selected, ...otherBands] = container.querySelectorAll('svg > rect:not([data-chart-end])')
    const selectedLeft = Number(selected?.getAttribute('x'))
    const selectedRight = selectedLeft + Number(selected?.getAttribute('width'))
    const barLefts = [...container.querySelectorAll('[data-chart-bar]')].map((bar) =>
      Number(bar.querySelector('rect')?.getAttribute('x'))
    )

    expect(otherBands).toEqual([])
    expect(barLefts.map((left) => left > selectedLeft && left < selectedRight)).toEqual([
      false,
      false,
      false,
      true
    ])
    expect(container.querySelectorAll('[data-chart-end]')).toHaveLength(1)
    expect(legendNames()).toEqual(['다시 클리어', '첫 클리어', '컨텐츠3'])
  })

  it('막대와 선에 값이 모두 없으면 아무것도 그리지 않는다', async () => {
    await render(
      <BarLineChart
        label="주차별 클리어"
        x={weeks}
        bars={bars.map((bar) => ({ ...bar, values: [0, 0, 0, 0] }))}
        layout="overlap"
        line={series(3, [null, null, null, null])}
        formats={formats}
      />
    )

    expect(container.innerHTML).toBe('')
  })
})
