// @vitest-environment jsdom
import { ChipGroup } from '@dfragon/ui'
import gsap from 'gsap'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { MOTION_QUERY } from '#shared/lib/animations/gsap-motion'
import { SegmentedChips } from './SegmentedChips'

const choices = [
  { value: 'fame', label: '명성' },
  { value: 'score', label: '점수' }
] as const

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each(['solid', 'underline'] as const)(
  '%s는 처음에 바로 배치하고 선택이 바뀔 때만 움직이며 크기가 바뀌면 즉시 맞춘다',
  async (variant) => {
    const matchMedia = window.matchMedia.bind(window)
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(matchMedia(query), { matches: query === MOTION_QUERY })
    )
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    let left = 50
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement
    ) {
      if (this.matches('.chip')) {
        return new DOMRect(this.textContent === '점수' ? left : 0, 0, 50, 32)
      }

      return new DOMRect(0, 0, 120, 32)
    })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    function render(value: 'fame' | 'score') {
      return act(async () =>
        root.render(
          <SegmentedChips variant={variant}>
            <ChipGroup
              aria-label="검색 기준"
              items={choices}
              value={value}
              onValueChange={vi.fn()}
            />
          </SegmentedChips>
        )
      )
    }

    try {
      await render('fame')
      const indicator = container.querySelector<HTMLElement>('[data-positioned]')!
      expect(indicator.style.left).toBe('0px')
      expect(gsap.getTweensOf(indicator)).toHaveLength(0)
      indicator.style.setProperty('--duration-state', '250ms')
      indicator.style.setProperty('--ease-standard', 'cubic-bezier(0.2, 0, 0, 1)')

      await render('score')
      const [slide] = gsap.getTweensOf(indicator)
      expect(slide?.duration()).toBe(0.25)
      slide?.pause().progress(0.5)
      expect(Number.parseFloat(indicator.style.left)).toBeCloseTo(44, 0)

      left = 60
      window.dispatchEvent(new Event('resize'))
      expect(indicator.style.left).toBe('60px')
      expect(gsap.getTweensOf(indicator)).toHaveLength(0)
    } finally {
      await act(async () => root.unmount())
      container.remove()
    }
  }
)
