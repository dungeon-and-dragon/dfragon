// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { AdventureNameForm } from './AdventureNameForm'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('검색어를 지우면 이름 칸으로 포커스를 돌리고 빈 이름은 제출하지 않는다', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const open = vi.fn()

  try {
    await act(async () =>
      root.render(<AdventureNameForm initialName="모험단1" onAdventureOpen={open} />)
    )
    const input = container.querySelector<HTMLInputElement>('input[aria-label="모험단 이름"]')!
    const submit = container.querySelector<HTMLButtonElement>('button[aria-label="검색"]')!
    expect(input.form?.getAttribute('role')).toBe('search')
    expect(input.form?.getAttribute('aria-label')).toBe('모험단 검색')
    expect(input.placeholder).toBe('모험단 이름')
    await act(async () => submit.click())
    expect(open).toHaveBeenCalledWith('모험단1')

    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="검색어 지우기"]')!.click()
    )
    expect(input.value).toBe('')
    expect(document.activeElement).toBe(input)
    expect(container.querySelector('[aria-label="검색어 지우기"]')).toBeNull()
    await act(async () => submit.click())
    expect(open).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
