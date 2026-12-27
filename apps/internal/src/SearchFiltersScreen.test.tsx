// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { FakeOpsApi } from '#ops-testing/fake-ops-api'
import { searchFilterChoice } from '#ops-testing/search-filter-choices'
import { OpsApp } from './OpsApp'
import { pageOf } from './pages'

let api: FakeOpsApi
let root: Root
let container: HTMLDivElement

beforeEach(() => {
  api = new FakeOpsApi()
  api.searchFilterChoices = [
    searchFilterChoice({ kind: 'equipmentSet', id: '1', name: '새벽 장비 세트' }),
    searchFilterChoice({ kind: 'uniqueItem', id: 'item-1', name: '별빛 팔찌', slotId: 'BRACELET' }),
    searchFilterChoice({
      kind: 'weapon',
      id: 'sword',
      name: '바람의 무기',
      typeDetail: '대검',
      rarity: '에픽',
      level: 115
    }),
    searchFilterChoice({
      kind: 'weapon',
      id: 'bow',
      name: '바람의 무기',
      typeDetail: '장궁',
      rarity: '레전더리',
      level: 110
    }),
    searchFilterChoice({ kind: 'oathSet', id: '1', name: '푸른 달의 서약', shown: true }),
    searchFilterChoice({ kind: 'oathSet', id: '2', name: '붉은 달의 서약', shown: true }),
    searchFilterChoice({
      kind: 'oathOption',
      id: '1',
      name: '푸른 달의 서약',
      option: '달의 가호',
      shown: true
    }),
    searchFilterChoice({
      kind: 'oathOption',
      id: '2',
      name: '붉은 달의 서약',
      option: '달의 가호',
      shown: true
    })
  ]
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

async function render(transport: typeof fetch = api.fetch) {
  const client = createOpsClient('http://ops.test/api/', transport)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      <OpsApp client={client} queryClient={queryClient} page={pageOf('/search-filters')} />
    )
  )
  await vi.waitFor(() => expect(container.querySelector('table, [role="alert"]')).not.toBeNull())
}

function element(selector: string, label?: string) {
  const result = [...document.querySelectorAll<HTMLElement>(selector)].find(
    (node) => label === undefined || node.textContent === label
  )

  if (result === undefined) {
    throw new Error(`${selector} ${label ?? ''} 요소가 없습니다.`)
  }

  return result
}

async function click(selector: string, label?: string) {
  await act(async () => element(selector, label).click())
}

async function select(label: string, option: string) {
  await click(`button[aria-label="${label}"]`)
  await click('[role="option"]', option)
}

function search(value: string) {
  const input = element('input[type="search"]')
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function rowLabels() {
  return [...container.querySelectorAll('tbody [role="switch"]')].map((toggle) =>
    toggle.getAttribute('aria-label')
  )
}

function toggleSelector(label: string) {
  return `[role="switch"][aria-label="${label} 공개"]`
}

it('검색 필터 메뉴에서 장비 세트와 유일 장비를 확인하고 같은 이름의 무기를 ID로 바꾼다', async () => {
  await render()
  const link = element('a[aria-current="page"]')
  expect(link.getAttribute('href')).toBe('/search-filters')
  expect(link.textContent).toBe('검색 필터')
  expect(rowLabels()).toEqual(['새벽 장비 세트 (1) 공개'])
  await click('[role="tab"]', '유일 장비')
  expect(rowLabels()).toEqual(['별빛 팔찌 (item-1) 공개'])
  expect(element('tbody').textContent).toContain('BRACELET')

  await click('[role="tab"]', '무기')
  search(' 바람의 무기 ')
  expect(rowLabels()).toEqual(['바람의 무기 (sword) 공개', '바람의 무기 (bow) 공개'])
  expect(element('tbody').textContent).toContain('대검')
  expect(element('tbody').textContent).toContain('장궁')
  await select('등급', '에픽')
  expect(rowLabels()).toEqual(['바람의 무기 (sword) 공개'])
  await select('레벨', '110')
  expect(rowLabels()).toEqual([])
  await select('등급', '전체')
  expect(rowLabels()).toEqual(['바람의 무기 (bow) 공개'])
  await select('상태', '비공개')
  await click(toggleSelector('바람의 무기 (bow)'))
  await vi.waitFor(() => expect(rowLabels()).toEqual([]))
  await select('상태', '공개')
  expect(rowLabels()).toEqual(['바람의 무기 (bow) 공개'])
  expect(api.writes()).toMatchObject([
    {
      method: 'PATCH',
      path: '/api/search-filters',
      body: { kind: 'weapon', id: 'bow', option: null, shown: true }
    }
  ])
})

it('무기는 한 페이지씩 렌더링하고 페이지 이동 후에도 전체 목록에서 ID를 검색한다', async () => {
  api.searchFilterChoices.push(
    ...Array.from({ length: 1500 }, (_, index) =>
      searchFilterChoice({ kind: 'weapon', id: `weapon-${index}`, name: `연습 무기 ${index}` })
    )
  )
  await render()
  await click('[role="tab"]', '무기')
  expect(rowLabels()).toHaveLength(50)
  expect(rowLabels()).toContain('바람의 무기 (sword) 공개')
  await click('nav.pagination button', '다음')
  expect(rowLabels()).toHaveLength(50)
  expect(rowLabels()).not.toContain('바람의 무기 (sword) 공개')
  search('weapon-1499')
  expect(rowLabels()).toEqual(['연습 무기 1499 (weapon-1499) 공개'])
  search('')
  expect(rowLabels()).toContain('바람의 무기 (sword) 공개')
})

it('서약 세트를 비공개로 바꿔도 선택지 설정이 보존되고 공개가 복원되면 다시 적용된다', async () => {
  await render()
  const parent = toggleSelector('푸른 달의 서약 (1)')
  const child = toggleSelector('푸른 달의 서약 (1) 달의 가호')

  await click('[role="tab"]', '서약 세트')
  await click(parent)
  await vi.waitFor(() => expect(element(parent).getAttribute('aria-checked')).toBe('false'))
  await click('[role="tab"]', '서약 선택지')
  await select('서약 세트', '푸른 달의 서약 (1)')
  expect(rowLabels()).toEqual(['푸른 달의 서약 (1) 달의 가호 공개'])
  expect(element(child).getAttribute('aria-checked')).toBe('true')
  await select('상태', '공개')
  expect(rowLabels()).toEqual([])
  await select('상태', '비공개')
  expect(rowLabels()).toEqual(['푸른 달의 서약 (1) 달의 가호 공개'])
  await select('서약 세트', '붉은 달의 서약 (2)')
  expect(rowLabels()).toEqual([])
  await select('상태', '공개')
  await click(toggleSelector('붉은 달의 서약 (2) 달의 가호'))
  await vi.waitFor(() => expect(rowLabels()).toEqual([]))

  await click('[role="tab"]', '서약 세트')
  await click(parent)
  await vi.waitFor(() => expect(element(parent).getAttribute('aria-checked')).toBe('true'))
  await click('[role="tab"]', '서약 선택지')
  await select('상태', '공개')
  expect(rowLabels()).toEqual(['푸른 달의 서약 (1) 달의 가호 공개'])
  expect(api.writes().map(({ body }) => body)).toEqual([
    { kind: 'oathSet', id: '1', option: null, shown: false },
    { kind: 'oathOption', id: '2', option: '달의 가호', shown: false },
    { kind: 'oathSet', id: '1', option: null, shown: true }
  ])
})

it('목록 응답이 잘못되면 조회 오류를 표시한다', async () => {
  await render(async (input, init) => {
    if (new Request(input, init).url.endsWith('/api/search-filters')) {
      return Response.json({ choices: [{ kind: 'weapon', shown: true }] })
    }

    return api.fetch(input, init)
  })
  expect(element('[role="alert"]').textContent).toBe('검색 필터 목록을 읽지 못했습니다.')
  expect(rowLabels()).toEqual([])
})

it('저장이 실패하면 이전 값을 유지하고 같은 설정을 다시 저장할 수 있다', async () => {
  let fail = true
  await render(async (input, init) => {
    if (fail && new Request(input, init).method === 'PATCH') {
      return new Response(null, { status: 500 })
    }

    return api.fetch(input, init)
  })
  const toggle = toggleSelector('새벽 장비 세트 (1)')
  await click(toggle)
  await vi.waitFor(() =>
    expect(element('[role="alert"]').textContent).toBe(
      '검색 필터의 공개 설정을 저장하지 못했습니다.'
    )
  )
  expect(element(toggle).getAttribute('aria-checked')).toBe('false')
  fail = false
  await click(toggle)
  await vi.waitFor(() => expect(element(toggle).getAttribute('aria-checked')).toBe('true'))
  expect(container.querySelector('[role="alert"]')).toBeNull()
})
