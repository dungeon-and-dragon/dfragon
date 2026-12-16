// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { it, expect } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { FakeOpsApi } from '#ops-testing/fake-ops-api'
import { OpsApp } from './OpsApp'
import { pageOf } from './pages'

it('보주는 최대 단계로 저장하고 경매 종류 변경을 취소하면 원래 값으로 돌아간다', async () => {
  const api = new FakeOpsApi()
  const itemName = '제6사도 디레지에 카드'
  api.labItems = [
    { category: 'AMULET', role: 'dealer', tier: '종결', items: [{ itemName, cost: null }] }
  ]
  const client = createOpsClient('http://ops.test/api/', api.fetch)
  const cache = new QueryClient()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  function click(text: string) {
    const button = [...container.querySelectorAll('button')].find(
      (node) => node.textContent === text
    )

    if (!button) {
      throw new Error(text)
    }

    act(() => button.click())
  }

  function control<T extends Element>(selector: string) {
    const found = container.querySelector<T>(selector)

    if (!found) {
      throw new Error(selector)
    }

    return found
  }

  function choose(field: HTMLSelectElement, value: string) {
    field.value = value
    act(() => {
      field.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  async function waitForText(text: string) {
    for (let i = 0; i < 50; i++) {
      if (container.textContent?.includes(text)) {
        return
      }
      await act(() => new Promise((resolve) => setTimeout(resolve, 5)))
    }

    throw new Error(text)
  }

  try {
    const page = pageOf('/auction-orbs')
    act(() => root.render(<OpsApp page={page} queryClient={cache} client={client} />))
    await waitForText('등록된 보주가 없습니다.')
    click('디레지에')
    click('보주 추가')
    const name = control<HTMLInputElement>('input[name=name]')
    name.value = '제6사도 디레지에 보주'
    choose(control('form select'), '0')
    click('저장')
    await waitForText('저장했습니다.')
    expect(api.auctionOrbs).toEqual([
      {
        name: name.value,
        cardName: itemName,
        slot: 'AMULET',
        role: 'dealer',
        icon: null,
        id: 1,
        itemId: null,
        sources: [{ content: 'diregie', kind: 'hard', stage: 'max', startsOn: null, endsOn: null }]
      }
    ])
    expect(container.textContent).not.toContain('지급 단계')
    expect(container.textContent).toContain('아포칼립스')
    const kind = () =>
      control<HTMLOptionElement>('option[value=special]').closest('select') as HTMLSelectElement
    choose(kind(), 'special')
    click('디레지에')
    expect(kind().value).toBe('special')
    click('취소')
    expect(container.textContent).not.toContain('저장했습니다.')
    expect(kind().value).toBe('hard')
    choose(kind(), 'special')
    click('저장')
    await waitForText('저장했습니다.')
    expect(api.auctionOrbs[0].sources[0].kind).toBe('special')
    expect(api.auctionOrbs[0].sources[0].stage).toBe('max')
  } finally {
    act(() => root.unmount())
    cache.clear()
    container.remove()
  }
})
