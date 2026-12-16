// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { RecapFrame } from './RecapFrame'

it('측정값이 0이면 CSS 높이를 쓰고, 이후 측정 요소의 높이는 폭 변경과 회전에서만 갱신한다', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)
  let probeHeight = 0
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

    expect(height()).toBe('')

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
})
