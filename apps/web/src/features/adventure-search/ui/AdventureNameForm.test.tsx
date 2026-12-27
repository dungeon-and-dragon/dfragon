// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { useRecentAdventureStore } from '#features/adventure-search/model/useRecentAdventureStore'
import { AdventureNameForm } from './AdventureNameForm'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('최근 본 모험단을 키보드로 살펴보고 닫거나 삭제하고 다시 검색할 수 있다', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const open = vi.fn()
  useRecentAdventureStore.setState({ recentAdventures: ['모험단1', '모험단2'] })

  try {
    await act(async () => root.render(<AdventureNameForm initialName="" onAdventureOpen={open} />))
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!
    await act(async () => input.focus())
    const popup = document.querySelector<HTMLElement>('[role="dialog"]')!
    const items = [...popup.querySelectorAll<HTMLButtonElement>('li button:first-child')]

    await pressKey(input, 'ArrowDown')
    expect(document.activeElement).toBe(items[0])
    await pressKey(items[0], 'ArrowDown')
    expect(document.activeElement).toBe(items[1])
    await pressKey(items[1], 'Escape')
    expect(document.activeElement).toBe(input)
    expect(popup.hasAttribute('data-open')).toBe(false)

    await act(async () => {
      input.blur()
      input.focus()
    })
    const remove = document.querySelector<HTMLButtonElement>(
      'button[aria-label="모험단2 최근 목록에서 지우기"]'
    )!
    await act(async () => remove.click())
    expect(document.activeElement).toBe(input)
    expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단1'])

    const firstItem = document.querySelector<HTMLButtonElement>('[role="dialog"] li button')!
    await act(async () => firstItem.click())
    expect(open).toHaveBeenCalledExactlyOnceWith('모험단1')
    expect(input.value).toBe('모험단1')
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})

async function pressKey(element: HTMLElement, key: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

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
