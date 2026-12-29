// @vitest-environment jsdom
import gsap from 'gsap'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MOTION_QUERY } from '#shared/lib/animations/gsap-motion'
import { mockMotionPreference } from '#testing/test-support/motion-preference'
import { TestRouter } from '#testing/test-support/test-router'
import { type Bar, RowBars } from './RowBars'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const bars: Bar[] = [
  { key: 'cain', name: '카인', value: 600, share: '60.0%' },
  { key: 'bakal', name: '바칼', value: 300, share: '30.0%' }
]

async function render(subgrid = false, rows: readonly Bar[] = bars): Promise<void> {
  await act(async () =>
    root.render(
      <TestRouter>
        <RowBars bars={rows} subgrid={subgrid} />
      </TestRouter>
    )
  )
  await vi.waitFor(() => expect(container.querySelector('ul')).not.toBeNull())
}

function tooltipText(): string | null {
  const tooltip = container.querySelector<HTMLElement>('ul + [aria-hidden="true"]')!
  if (tooltip.style.visibility === 'hidden') {
    return null
  }

  return tooltip.textContent
}

function moveMouse(from: Element, to: Element): Promise<void> {
  return act(async () => {
    from.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: to }))
    to.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: from }))
  })
}

it('상세 행을 접고 다시 펼치면 같은 화살표가 회전하고 연결된 목록이 돌아온다', async () => {
  await render(false, [{ key: 'servers', name: '서버', value: 900, details: { bars, max: 600 } }])
  const toggle = container.querySelector<HTMLButtonElement>('button[aria-label="서버 접기"]')!
  const arrow = toggle.querySelector('svg[data-open]')

  expect(arrow).not.toBeNull()
  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(arrow?.hasAttribute('data-open')).toBe(false)
  expect(container.textContent).not.toContain('바칼')

  await act(async () => toggle.click())
  expect(toggle.querySelector('svg[data-open]')).toBe(arrow)
  const panel = document.getElementById(toggle.getAttribute('aria-controls')!)
  expect(panel?.textContent).toContain('바칼')
})

it('공통 열을 쓰는 행은 최종 숫자만 보조 기술에 노출하고 칸 폭을 재지 않는다', async () => {
  const measure = vi.spyOn(Element.prototype, 'getBoundingClientRect')
  await render(true)

  const value = container.querySelector('[data-chart-value]')!
  const count = value.querySelector('[data-chart-count]')
  const readableValues = [...value.querySelectorAll(':scope > :not([aria-hidden="true"])')]
  const measuredCells = measure.mock.contexts.filter(
    (element) =>
      element instanceof Element && element.matches('[data-chart-name], [data-chart-value]')
  )

  expect(count?.getAttribute('aria-hidden')).toBe('true')
  expect(readableValues.map((element) => element.textContent)).toEqual(['600'])
  expect(measuredCells).toEqual([])
})

it('진입 모션 중 값이 바뀌면 이전 모션이 새 숫자와 막대 길이를 덮지 않는다', async () => {
  const matchMedia = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === MOTION_QUERY })
  )
  const createTimeline = vi.spyOn(gsap, 'timeline')
  await render(true, [
    { key: 'cain', name: '카인', value: 12345 },
    { key: 'bakal', name: '바칼', value: 300 }
  ])

  const timeline = createTimeline.mock.results[0]!.value
  timeline.pause(0.2)
  await render(true, [
    { key: 'cain', name: '카인', value: 9 },
    { key: 'bakal', name: '바칼', value: 300 }
  ])

  const mark = container.querySelector<HTMLElement>('[data-chart-mark]')!
  const count = container.querySelector('[data-chart-count]')!
  timeline.progress(0.8)

  expect(mark.style.width).toBe('')
  expect(mark.style.getPropertyValue('--bar-width')).toBe('3%')
  timeline.progress(1)

  expect(count.textContent).toBe('9')
})

it('행에 마우스를 올리면 그 행의 비율을 띄우고 목록을 벗어나면 지운다', async () => {
  await render()

  const row = container.querySelector('li')!
  expect(tooltipText()).toBeNull()

  await moveMouse(document.body, row)
  expect(tooltipText()).toBe('60.0%')

  await moveMouse(row, document.body)
  expect(tooltipText()).toBeNull()
})

it('행 사이 간격을 지나도 비율 툴팁을 닫지 않고 다음 행의 비율로 바꾼다', async () => {
  await render()

  const list = container.querySelector('ul')!
  const [firstRow, secondRow] = [...list.querySelectorAll('li')]
  await moveMouse(document.body, firstRow!)
  await moveMouse(firstRow!, list)
  expect(tooltipText()).toBe('60.0%')

  await moveMouse(list, secondRow!)
  expect(tooltipText()).toBe('30.0%')

  await moveMouse(secondRow!, document.body)
  expect(tooltipText()).toBeNull()
})

it('이동 중 다시 그린 툴팁은 현재 위치에서 이어지고 모션을 줄이면 목표 행에 바로 도착한다', async () => {
  const setReducedMotion = mockMotionPreference()
  await render(true)
  const [first, second] = [...container.querySelectorAll('li')]
  const tooltip = container.querySelector<HTMLElement>('ul + [aria-hidden="true"]')!
  vi.spyOn(second!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 100, 0))
  await moveMouse(document.body, first!)
  for (const tween of gsap.getTweensOf(tooltip)) {
    tween.progress(1)
  }

  await moveMouse(first!, second!)
  const slide = gsap.getTweensOf(tooltip).find((tween) => tween.vars.y != null)
  expect(slide?.duration()).toBe(0.2)
  slide?.pause().progress(0.25)
  const midway = Number(gsap.getProperty(tooltip, 'y'))
  expect(midway).toBeGreaterThan(0)
  expect(midway).toBeLessThan(100)

  gsap.globalTimeline.pause()

  try {
    await render(true, [...bars])
    expect(gsap.getProperty(tooltip, 'y')).toBe(midway)

    const mark = second!.querySelector<HTMLElement>('[data-chart-mark]')!
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000)
    vi.spyOn(mark.parentElement!, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 100, 500, 0)
    )
    vi.spyOn(mark, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 200, 0))

    setReducedMotion(true)
    expect(gsap.getProperty(tooltip, 'x')).toBe(208)
    expect(gsap.getProperty(tooltip, 'y')).toBe(100)
    expect(gsap.getTweensOf(tooltip)).toHaveLength(0)
  } finally {
    gsap.globalTimeline.resume()
  }
})

it('막대 진입 중 모션을 줄이면 이동 중이 아닌 툴팁도 최종 막대 끝에 맞춘다', async () => {
  const setReducedMotion = mockMotionPreference()

  await render(true)

  const row = container.querySelector('li')!
  const mark = row.querySelector<HTMLElement>('[data-chart-mark]')!
  const growth = gsap.getTweensOf(mark).find((tween) => tween.vars.width != null)!
  const tooltip = container.querySelector<HTMLElement>('ul + [aria-hidden="true"]')!

  growth.parent!.pause(growth.startTime() + growth.duration() / 2)
  expect(growth.progress()).toBeCloseTo(0.5)

  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000)
  vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 40, 500, 24))
  vi.spyOn(mark.parentElement!, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 40, 500, 24)
  )
  vi.spyOn(mark, 'getBoundingClientRect').mockImplementation(() => {
    const width = mark.style.width === '' ? 400 : 100

    return new DOMRect(0, 40, width, 24)
  })

  await moveMouse(document.body, row)

  for (const tween of gsap.getTweensOf(tooltip)) {
    tween.progress(1)
  }

  expect(gsap.getProperty(tooltip, 'x')).toBe(108)
  expect(gsap.getTweensOf(tooltip)).toHaveLength(0)

  setReducedMotion(true)
  expect(mark.style.width).toBe('')
  expect(gsap.getProperty(tooltip, 'x')).toBe(408)
  expect(gsap.getProperty(tooltip, 'y')).toBe(52)
  expect(tooltip.style.opacity).toBe('1')
})

it('툴팁을 닫는 중 모션을 줄이면 다시 열리지 않는다', async () => {
  const setReducedMotion = mockMotionPreference()
  await render(true)

  const row = container.querySelector('li')!
  const tooltip = container.querySelector<HTMLElement>('ul + [aria-hidden="true"]')!

  await moveMouse(document.body, row)

  for (const tween of gsap.getTweensOf(tooltip)) {
    tween.progress(1)
  }

  expect(tooltip.style.opacity).toBe('1')
  await moveMouse(row, document.body)
  expect(gsap.getTweensOf(tooltip)).not.toHaveLength(0)

  setReducedMotion(true)
  expect(tooltip.style.visibility).toBe('hidden')
  expect(gsap.getTweensOf(tooltip)).toHaveLength(0)
})
