// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { useLockedViewportHeight } from './useLockedViewportHeight'

function Frame(): React.JSX.Element {
  const { frameRef, probeRef } = useLockedViewportHeight()

  return (
    <div ref={frameRef}>
      <div ref={probeRef} />
    </div>
  )
}

it('처음 측정한 높이는 세로 resize에서 유지되고 폭 변경과 회전에서 갱신된다', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)
  const viewport = { width: 375, height: 667 }
  const rect = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(0, 0, 0, viewport.height))
  vi.stubGlobal('innerWidth', viewport.width)

  try {
    await act(async () => root.render(<Frame />))
    const frame = container.firstElementChild as HTMLElement
    const height = () => frame.style.getPropertyValue('--recap-viewport-height')

    expect(height()).toBe('667px')

    viewport.height = 710
    window.dispatchEvent(new Event('resize'))
    expect(height()).toBe('667px')

    viewport.width = 420
    vi.stubGlobal('innerWidth', viewport.width)
    window.dispatchEvent(new Event('resize'))
    expect(height()).toBe('710px')

    viewport.height = 390
    window.dispatchEvent(new Event('orientationchange'))
    expect(height()).toBe('390px')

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
