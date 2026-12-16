// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { StateMessage } from './StateMessage'

it('대기에서 오류, 빈 상태로 바뀔 때 이전 알림과 대기 표시를 남기지 않는다', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)

  try {
    await act(async () =>
      root.render(<StateMessage kind="pending">스킬 창을 받는 중입니다.</StateMessage>)
    )
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1)
    expect(container.querySelector('[aria-busy="true"] [role="status"]')?.textContent).toBe(
      '스킬 창을 받는 중입니다.'
    )
    expect(container.querySelector('[role="alert"]')).toBeNull()

    await act(async () =>
      root.render(<StateMessage kind="error">스킬 창을 받지 못했습니다.</StateMessage>)
    )
    expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '스킬 창을 받지 못했습니다.'
    )
    expect(container.querySelector('[role="status"], [aria-busy]')).toBeNull()

    await act(async () =>
      root.render(<StateMessage kind="empty">캐릭터를 찾지 못했습니다.</StateMessage>)
    )
    expect(container.textContent).toBe('캐릭터를 찾지 못했습니다.')
    expect(container.querySelector('[role="alert"], [role="status"], [aria-busy]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
  }
})
