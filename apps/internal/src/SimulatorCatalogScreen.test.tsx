// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { FakeOpsApi } from '#ops-testing/fake-ops-api'
import { OpsApp } from './OpsApp'
import { pageOf } from './pages'

it('운영 화면에서 아티팩트 상태와 색상을 바꾸고 초기 항목을 여러 번 적재해도 기존 항목을 유지한다', async () => {
  const api = new FakeOpsApi()
  const client = createOpsClient('http://ops.test/api/', api.fetch)
  const cache = new QueryClient()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  function control<T extends Element>(selector: string): T {
    const element = container.querySelector<T>(selector)
    if (!element) {
      throw new Error(selector)
    }

    return element
  }

  function click(text: string) {
    const button = [...container.querySelectorAll('button')].find((node) =>
      node.textContent?.trim().startsWith(text)
    )
    if (!button) {
      throw new Error(text)
    }

    act(() => button.click())
  }

  function choose(name: string, value: string) {
    const field = control<HTMLSelectElement>(`select[name=${name}]`)
    act(() => {
      field.value = value
      field.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  async function visible(text: string) {
    await vi.waitFor(() => expect(container.textContent).toContain(text))
  }

  try {
    const page = pageOf('/simulator-catalog')
    act(() => root.render(<OpsApp page={page} queryClient={cache} client={client} />))
    await visible('등록된 항목이 없습니다.')
    click('크리쳐 아티팩트')
    click('항목 추가')
    expect(
      [...control<HTMLSelectElement>('select[name=itemRarity]').options].map(
        (option) => option.value
      )
    ).toEqual(['유니크', '레전더리', '레어'])
    control<HTMLInputElement>('input[name=itemName]').value = '합성 아티팩트'
    choose('itemRarity', '레전더리')
    choose('status', 'pending')
    choose('slotColor-0', 'GREEN')
    click('저장')
    await visible('저장했습니다.')
    const created = api.simulatorCatalog.find((item) => item.itemName === '합성 아티팩트')
    expect(created).toMatchObject({
      itemId: null,
      itemName: '합성 아티팩트',
      itemRarity: '레전더리',
      status: 'pending',
      scopes: [{ slotColor: 'GREEN' }]
    })

    click('합성 아티팩트')
    control<HTMLInputElement>('input[name=itemId]').value = 'a'.repeat(32)
    const enabled = control<HTMLInputElement>('input[name=enabled]')
    act(() => enabled.click())
    choose('status', 'ready')
    choose('slotColor-0', 'RED')
    click('저장')
    await visible('준비 완료, 숨김')
    expect(api.simulatorCatalog.find((item) => item.id === created?.id)).toMatchObject({
      itemId: 'a'.repeat(32),
      status: 'ready',
      enabled: false,
      scopes: [{ slotColor: 'RED' }]
    })

    click('기민한 적룡의 날개')
    const itemId = control<HTMLInputElement>('input[name=itemId]').value
    expect(control<HTMLSelectElement>('select[name=itemRarity]').value).toBe('레어')
    act(() => control<HTMLInputElement>('input[name=enabled]').click())
    click('저장')
    await visible('레어, 준비 완료, 숨김')
    const hidden = api.simulatorCatalog.find(({ itemName }) => itemName === '기민한 적룡의 날개')
    expect(hidden).toMatchObject({
      id: `artifact:${itemId}`,
      itemId,
      itemRarity: '레어',
      enabled: false,
      scopes: [{ slotColor: 'BLUE' }]
    })

    click('초기 시드 적재')
    await visible('개 항목을 추가했습니다.')
    click('초기 시드 적재')
    await visible('추가할 초기 항목이 없습니다.')
    click('플래티넘')
    await visible('플래티넘 엠블렘[')
    expect(api.simulatorCatalog.filter(({ kind }) => kind === 'artifact')).toHaveLength(2)
    click('크리쳐 아티팩트')
    click('기민한 적룡의 날개')
    const checkbox = control<HTMLInputElement>('input[name=enabled]')
    expect(checkbox.checked).toBe(false)
    act(() => checkbox.click())
    click('저장')
    await visible('저장했습니다.')
    expect(api.simulatorCatalog.find(({ id }) => id === hidden?.id)).toEqual({
      ...hidden,
      enabled: true
    })
  } finally {
    act(() => root.unmount())
    cache.clear()
    container.remove()
  }
})
