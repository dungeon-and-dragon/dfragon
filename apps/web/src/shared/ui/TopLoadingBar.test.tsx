// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { TopLoadingProvider } from './TopLoadingBar'
import { useTopLoading } from './use-top-loading'

function LoadingTask({ active }: { active: boolean }): null {
  useTopLoading(active)

  return null
}

it('동시에 작업해도 막대는 하나이고 마지막 작업이 끝나거나 화면을 떠나면 막대를 숨긴다', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)

  function render(first: boolean, second: boolean): Promise<void> {
    return act(async () =>
      root.render(
        <StrictMode>
          <TopLoadingProvider>
            <LoadingTask active={first} />
            {second && <LoadingTask active />}
          </TopLoadingProvider>
        </StrictMode>
      )
    )
  }

  const progressBars = () => container.querySelectorAll('[role="progressbar"]')
  const statusText = () => container.querySelector('[role="status"]')?.textContent

  try {
    await render(false, false)
    expect(progressBars()).toHaveLength(0)
    expect(statusText()).toBe('')

    await render(true, true)
    expect(progressBars()).toHaveLength(1)
    expect(progressBars()[0]?.getAttribute('aria-label')).toBe('처리 중')
    expect(progressBars()[0]?.hasAttribute('aria-valuenow')).toBe(false)
    expect(statusText()).toBe('처리 중')

    await render(false, true)
    expect(progressBars()).toHaveLength(1)

    await render(false, false)
    expect(progressBars()).toHaveLength(0)
    expect(statusText()).toBe('')
  } finally {
    await act(async () => root.unmount())
  }
})
