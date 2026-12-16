// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { RecapFrame } from './RecapFrame'

it.each([
  { initialHeight: 0, expectedHeight: '' },
  { initialHeight: 600, expectedHeight: '600px' }
])(
  '초기 측정값이 $initialHeight px일 때 높이를 잠그고 폭 변경과 회전에서 갱신한다',
  async ({ initialHeight, expectedHeight }) => {
    const container = document.createElement('div')
    const root = createRoot(container)
    let probeHeight = initialHeight
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function mockRect(this: HTMLElement) {
        const height = this.classList.contains('h-svh') ? probeHeight : 900

        return new DOMRect(0, 0, 0, height)
      })
    vi.stubGlobal('innerWidth', 375)

    try {
      await act(async () => root.render(<RecapFrame fullscreen>{null}</RecapFrame>))
      const frame = container.firstElementChild as HTMLElement
      const height = () => frame.style.getPropertyValue('--recap-viewport-height')

      expect(height()).toBe(expectedHeight)

      probeHeight = 667
      vi.stubGlobal('innerWidth', 420)
      window.dispatchEvent(new Event('resize'))
      expect(height()).toBe('667px')

      probeHeight = 710
      window.dispatchEvent(new Event('resize'))
      expect(height()).toBe('667px')

      window.dispatchEvent(new Event('orientationchange'))
      expect(height()).toBe('710px')

      await act(async () => root.unmount())
      rect.mockClear()
      window.dispatchEvent(new Event('orientationchange'))
      expect(rect).not.toHaveBeenCalled()
    } finally {
      await act(async () => root.unmount())
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    }
  }
)
