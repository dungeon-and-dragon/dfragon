// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LineChart, type LineSeries } from './LineChart'

const PATH_X_PATTERN = /(?:M|C[\d.]+ [\d.]+ [\d.]+ [\d.]+ )([\d.]+) /g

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
})

async function render(element: React.JSX.Element): Promise<void> {
  await act(async () => root.render(element))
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

function centerXOf(mark: Element): number {
  return Number(mark.getAttribute('x')) + Number(mark.getAttribute('width')) / 2
}

function legendNames(): string[] {
  return [...container.querySelectorAll('ul li')]
    .filter((item) => item.querySelector('i') != null)
    .map((item) => item.textContent ?? '')
}

describe('LineChart', () => {
  it('값이 없는 칸에서 선을 끊고 계열마다 마지막 값에 끝점을 둔다', async () => {
    await render(
      <LineChart
        label="주간 클리어율"
        x={weeks}
        series={[series(1, [10, 20, null, 40]), series(2, [null, 30, 35, null])]}
        formatTick={formatPercent}
        formatValue={formatPercent}
      />
    )

    expect(container.querySelectorAll('path')).toHaveLength(3)
    const lastXs = [...container.querySelectorAll('path')]
      .slice(1)
      .map((path) => path.getAttribute('d')?.match(/([\d.]+) [\d.]+(?: h0)?$/)?.[1])
    const endXs = [...container.querySelectorAll('[data-chart-end]')].map((end) =>
      centerXOf(end).toFixed(1)
    )

    expect(endXs).toEqual(lastXs)
    expect(legendNames()).toEqual(['컨텐츠1', '컨텐츠2'])
  })

  it('범례를 누르면 그 계열의 선을 빼고 축을 남은 계열에 맞추며 마지막 남은 계열은 끄지 않는다', async () => {
    await render(
      <LineChart
        label="주간 클리어율"
        x={weeks}
        series={[series(1, [10, 20, 30, 40]), series(2, [70, 80, 90, 95])]}
        formatTick={formatPercent}
        formatValue={formatPercent}
      />
    )

    const lineCount = () => container.querySelectorAll('[data-chart-reveal] path').length
    const axisTexts = () => [...container.querySelectorAll('text')].map((text) => text.textContent)
    const [low, high] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]

    expect(lineCount()).toBe(2)
    expect(axisTexts()).toContain('100%')

    await act(async () => high!.click())

    expect(lineCount()).toBe(1)
    expect(high!.getAttribute('aria-pressed')).toBe('false')
    expect(axisTexts()).not.toContain('100%')
    expect(legendNames()).toEqual(['컨텐츠1', '컨텐츠2'])

    await act(async () => low!.click())

    expect(lineCount()).toBe(1)
    expect(low!.getAttribute('aria-pressed')).toBe('true')

    await act(async () => high!.click())

    expect(lineCount()).toBe(2)
  })

  it('계열을 끄면 남은 계열에 값이 있는 첫 칸부터 마지막 칸까지만 그린다', async () => {
    await render(
      <LineChart
        label="주간 클리어율"
        x={weeks}
        series={[series(1, [10, 20, 30, 40]), series(2, [null, null, 35, 45])]}
        formatTick={formatPercent}
        formatValue={formatPercent}
      />
    )

    const columnCount = () => container.querySelectorAll('[role="group"] > ul > li').length
    const [early] = [...container.querySelectorAll<HTMLButtonElement>('ul li button')]

    expect(columnCount()).toBe(4)

    await act(async () => early!.click())

    expect(columnCount()).toBe(2)

    await act(async () => early!.click())

    expect(columnCount()).toBe(4)
  })

  it('계열이 하나면 범례를 두지 않는다', async () => {
    await render(
      <LineChart
        label="주간 클리어율"
        x={weeks}
        series={[series(1, [10, 20, 30, 40])]}
        formatTick={formatPercent}
        formatValue={formatPercent}
      />
    )

    expect(legendNames()).toEqual([])
  })

  it('계열에 값이 하나도 없으면 아무것도 그리지 않는다', async () => {
    await render(
      <LineChart
        label="주간 클리어율"
        x={weeks}
        series={[series(1, [null, null, null, null])]}
        formatTick={formatPercent}
        formatValue={formatPercent}
      />
    )

    expect(container.innerHTML).toBe('')
  })

  it('timeAxis를 넘기면 칸을 칸마다 둔 at 값의 비율로 두고 축 글자는 ticks로 둔다', async () => {
    const timed = [
      { key: 'first', title: '처음', tick: '1주차', at: 0 },
      { key: 'second', title: '중간', tick: null, at: 10 },
      { key: 'third', title: '끝', tick: null, at: 40 }
    ]

    await render(
      <LineChart
        label="명성 추이"
        x={timed}
        series={[series(1, [10, 20, 30])]}
        formatTick={formatPercent}
        formatValue={formatPercent}
        timeAxis={{ min: 0, max: 40, ticks: [{ at: 20, label: '중간' }] }}
      />
    )

    const path = container.querySelector('path')?.getAttribute('d') ?? ''
    const xs = [...path.matchAll(PATH_X_PATTERN)].map((match) => Number(match[1]))
    const [first = 0, second = 0, third = 0] = xs
    const axisTexts = [...container.querySelectorAll('text')].map((text) => text.textContent)

    expect((second - first) / (third - first)).toBeCloseTo(0.25)
    expect(axisTexts).toContain('중간')
    expect(axisTexts).not.toContain('1주차')
  })

  it('16px보다 가까운 두 점의 클릭 영역을 중간에서 나눠 각 점을 따로 선택한다', async () => {
    const onSelect = vi.fn()
    const timed = [
      { key: 'first', title: '처음', tick: null, at: 0 },
      { key: 'previous', title: '직전', tick: null, at: 98 },
      { key: 'latest', title: '최근', tick: null, at: 100 }
    ]
    await render(
      <LineChart
        label="명성 추이"
        x={timed}
        series={[series(1, [10, 20, 30])]}
        formatTick={String}
        formatValue={String}
        timeAxis={{ min: 0, max: 100, ticks: [] }}
        onSelect={onSelect}
      />
    )

    const marks = [...container.querySelectorAll('svg g[clip-path] rect')]
    const previousX = centerXOf(marks[1]!)
    const latestX = centerXOf(marks[2]!)
    const midpoint = (previousX + latestX) / 2
    const areas = [...container.querySelectorAll<HTMLElement>('[role="group"] li')]
    const previous = areas[1]!
    const latest = areas[2]!
    const edge = (element: HTMLElement) =>
      parseFloat(element.style.left) + parseFloat(element.style.width)

    expect(latestX - previousX).toBeGreaterThan(0)
    expect(latestX - previousX).toBeLessThan(16)
    expect(parseFloat(previous.style.left)).toBeLessThan(previousX)
    expect(edge(previous)).toBeCloseTo(midpoint)
    expect(parseFloat(latest.style.left)).toBeCloseTo(midpoint)
    expect(edge(latest)).toBeGreaterThan(latestX)
    await act(async () => previous.querySelector('button')!.click())
    await act(async () => latest.querySelector('button')!.click())
    expect(onSelect.mock.calls).toEqual([['previous'], ['latest']])
  })

  it('시간 축에서 두 점이 1px 안에 겹치면 기록 순서대로 점과 눈금을 배치한다', async () => {
    const timed = [
      { key: 'first', title: '처음', tick: '11-17', at: 0 },
      { key: 'previous', title: '직전', tick: '12-28', at: 999 },
      { key: 'latest', title: '최근', tick: '12-29', at: 1000 }
    ]

    await render(
      <LineChart
        label="명성 추이"
        x={timed}
        series={[series(1, [10, 20, 20])]}
        formatTick={String}
        formatValue={String}
        timeAxis={{ min: 0, max: 1000, ticks: [{ at: 500, label: '12-08' }] }}
        onSelect={vi.fn()}
      />
    )

    const marks = [...container.querySelectorAll('svg g[clip-path] rect')]
    const labels = [...container.querySelectorAll('text')].map((element) => element.textContent)
    expect(centerXOf(marks[2]!) - centerXOf(marks[1]!)).toBeGreaterThan(9)
    expect(labels).toContain('12-28')
    expect(labels).not.toContain('12-08')
  })

  it('칸이 많아 축 글자가 겹치면 마지막 칸의 글자를 남기고 겹치지 않는 고른 간격으로만 둔다', async () => {
    const days = Array.from({ length: 60 }, (_, index) => {
      const tick = `01-${String(index + 1).padStart(2, '0')}`

      return { key: tick, title: tick, tick }
    })

    await render(
      <LineChart
        label="주간 클리어율"
        x={days}
        series={[
          series(
            1,
            days.map((_, index) => index)
          )
        ]}
        formatTick={formatPercent}
        formatValue={formatPercent}
      />
    )

    const labels = [...container.querySelectorAll('text')].filter((text) =>
      text.textContent?.startsWith('01-')
    )
    const xs = labels.map((text) => Number(text.getAttribute('x')))
    const gaps = xs.slice(1).map((x, index) => x - (xs[index] ?? 0))

    expect(labels.at(-1)?.textContent).toBe('01-60')
    expect(labels.length).toBeGreaterThan(5)
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(35)
    expect(new Set(gaps.map((gap) => gap.toFixed(1))).size).toBe(1)
  })

  it('selectedKey 칸에 세로선과 점을 두고, fitValues면 0이 아닌 값부터 축을 둔다', async () => {
    await render(
      <LineChart
        label="명성 추이"
        x={weeks.slice(0, 3)}
        series={[series(1, [134000, 135000, 136000])]}
        formatTick={String}
        formatValue={String}
        selectedKey="week-1"
        fitValues
      />
    )

    const path = container.querySelector('path')?.getAttribute('d') ?? ''
    const secondX = [...path.matchAll(PATH_X_PATTERN)].map((match) => match[1])[1]
    const crosshair = [...container.querySelectorAll('line')].find(
      (line) => line.getAttribute('x1') === line.getAttribute('x2')
    )
    const selectedMarks = [...container.querySelectorAll('svg > rect')]
    const ticks = [...container.querySelectorAll('text')].map((text) => text.textContent)

    expect(Number(crosshair?.getAttribute('x1')).toFixed(1)).toBe(Number(secondX).toFixed(1))
    expect(selectedMarks.map((mark) => centerXOf(mark).toFixed(1))).toEqual([
      Number(secondX).toFixed(1)
    ])
    expect(ticks).not.toContain('0')
  })

  it('빈 값으로 그린 뒤 값이 들어오면 그때 차트 크기를 재기 시작한다', async () => {
    const observed: Element[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(element: Element): void {
          observed.push(element)
        }

        disconnect(): void {}
      }
    )
    const empty = [series(1, [null, null, null, null])]
    const filled = [series(1, [10, 20, 30, 40])]

    try {
      await render(
        <LineChart
          label="주간 클리어율"
          x={weeks}
          series={empty}
          formatTick={formatPercent}
          formatValue={formatPercent}
        />
      )
      await render(
        <LineChart
          label="주간 클리어율"
          x={weeks}
          series={filled}
          formatTick={formatPercent}
          formatValue={formatPercent}
        />
      )
    } finally {
      vi.unstubAllGlobals()
    }

    expect(observed).toEqual([container.querySelector('[aria-label="주간 클리어율"]')])
  })
})
