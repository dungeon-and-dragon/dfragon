// @vitest-environment jsdom
import type { ProfessionCatalogRecipe, ProfessionsCatalog } from '@dfragon/lib/professions'
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { FakeOpsApi } from '#ops-testing/fake-ops-api'
import { OpsApp } from './OpsApp'
import { pageOf } from './pages'

const equipment = { name: '합성 장비', requiredLevel: 1, confirmed: false }
const bracelet = { ...equipment, successBonusPercent: 1 }
const craft = { bracelet, support: { ...equipment, chancePercent: 1, outputPercent: 2 } }
const potion: ProfessionCatalogRecipe = {
  recipeKey: 'alchemist-000000000001',
  profession: 'alchemist',
  kind: 'craft',
  name: '합성 물약',
  category: 'craft',
  requiredLevel: 2,
  cardGrade: null,
  output: { itemKey: 'sample', quantity: 1 },
  materials: [],
  beadMaterials: [],
  acquisition: 'default',
  recipeLearnCostGold: null,
  masteryXpRule: { type: 'level' }
}
const grades = ['common', 'uncommon', 'rare', 'unique', 'legendary', 'epic'] as const
const catalog: ProfessionsCatalog = {
  schemaVersion: 1,
  bundleVersion: 'abcd1234',
  generatedAt: '2026-01-01',
  constants: { auctionFeeRate: 0.01, colorlessCubeItemKey: 'sample' },
  items: {
    sample: {
      key: 'sample',
      name: '합성 물약',
      neopleItemId: '00000000000000000000000000000001',
      rarity: null,
      hasOfficialIcon: true,
      tradeable: false,
      npcGoldPrice: null,
      abelloExchange: null
    }
  },
  recipes: [
    potion,
    { ...potion, recipeKey: 'alchemist-000000000002', name: '합성 재료 A', category: 'conversion' },
    {
      ...potion,
      recipeKey: 'doll-controller-000000000001',
      profession: 'doll_controller',
      name: '합성 인형'
    },
    ...grades.map(
      (cardGrade): ProfessionCatalogRecipe => ({
        ...potion,
        recipeKey: `enchanter-${cardGrade}`,
        profession: 'enchanter',
        kind: 'enchant_scroll',
        name: `합성 주문서 ${cardGrade}`,
        category: 'scroll',
        cardGrade,
        output: null,
        masteryXpRule: { type: 'card' }
      })
    )
  ],
  masteryTable: {
    levels: [],
    compound: {},
    cards: [],
    toolXp: {},
    xpInterpretationConfirmed: false,
    failureConsumption: null,
    batchLimit: null
  },
  equipmentEffects: {
    alchemist: craft,
    doll_controller: craft,
    enchanter: { bracelet, support: { ...equipment, materialChangePercent: -1, rounding: null } },
    disjointer: {
      bracelet: { ...equipment, chancePercent: 1, extraXp: 1 },
      support: { ...equipment, outputBonusPercent: 1 }
    }
  },
  disassembler: {
    levels: [],
    initialDurability: 1,
    durabilityLossValues: [1, 2],
    xpValues: [0, 1],
    equipmentLevelGroups: [],
    lossPerItem: null
  }
}
let api: FakeOpsApi
let root: Root
let container: HTMLDivElement

beforeEach(() => {
  api = new FakeOpsApi()
  api.professionsCatalog = catalog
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
    root.render(<OpsApp client={client} queryClient={queryClient} page={pageOf('/professions')} />)
  )
  await vi.waitFor(() => expect(container.querySelector('table, [role="alert"]')).not.toBeNull())
}

function element(selector: string, text?: string) {
  const target = [...document.querySelectorAll<HTMLElement>(selector)].find(
    (node) => text === undefined || node.textContent === text
  )

  if (!target) {
    throw new Error(`${selector} ${text ?? ''} 요소가 없습니다.`)
  }

  return target
}

async function click(selector: string, text?: string) {
  await act(async () => element(selector, text).click())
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

function names() {
  return [...container.querySelectorAll('tbody [aria-label$=" 노출"]')].map((toggle) =>
    toggle.getAttribute('aria-label')
  )
}

it('저장하지 않은 제조법은 숨기고, 현재 번들의 전체와 탭별 노출 개수를 표시한다', async () => {
  const updatedAt = api.now()

  for (const recipeKey of [potion.recipeKey, 'removed']) {
    api.professionRecipes.set(recipeKey, { recipeKey, shown: true, updatedAt })
  }

  await render()
  expect(element('a[aria-current="page"]').getAttribute('href')).toBe('/professions')
  expect(element('[aria-label="합성 물약 노출"]').getAttribute('aria-checked')).toBe('true')
  expect(element('[aria-label="합성 재료 A 노출"]').getAttribute('aria-checked')).toBe('false')
  expect(element('tbody img').getAttribute('src')).toBe(
    'https://img-api.neople.co.kr/df/items/00000000000000000000000000000001'
  )
  expect(container.textContent).toContain('전체 1 / 9')
  expect(container.textContent).toContain('연금술사 1 / 2')
  await click('[role="tab"]', '인형사')
  expect(names()).toEqual(['합성 인형 노출'])
  expect(container.textContent).toContain('인형사 0 / 1')
})

it('주문서 여섯 등급마다 스위치 하나로 해당 제조법만 바꾼다', async () => {
  await render()
  await click('[role="tab"]', '마법부여가')
  expect(names()).toEqual(grades.map((grade) => `합성 주문서 ${grade} 노출`))
  expect(container.querySelector('tbody img')).toBeNull()

  for (const grade of grades) {
    const selector = `[aria-label="합성 주문서 ${grade} 노출"]`
    expect(element(selector).getAttribute('aria-checked')).toBe('false')
    await click(selector)
    await vi.waitFor(() => expect(element(selector).getAttribute('aria-checked')).toBe('true'))
  }

  expect(api.writes().map(({ method, path, body }) => ({ method, path, body }))).toEqual(
    grades.map((grade) => ({
      method: 'PATCH',
      path: `/api/profession-recipes/enchanter-${grade}`,
      body: { shown: true }
    }))
  )
  expect(container.textContent).toContain('마법부여가 6 / 6')

  const epic = '[aria-label="합성 주문서 epic 노출"]'
  await click(epic)
  await vi.waitFor(() => expect(element(epic).getAttribute('aria-checked')).toBe('false'))
  expect(element('[aria-label="합성 주문서 common 노출"]').getAttribute('aria-checked')).toBe(
    'true'
  )
  expect(container.textContent).toContain('마법부여가 5 / 6')
})

it('검색과 카테고리, 노출 상태를 함께 적용하고 저장 뒤 목록을 갱신한다', async () => {
  await render()
  search(' 재료 a ')
  expect(names()).toEqual(['합성 재료 A 노출'])
  await select('카테고리', '일반 제작')
  expect(container.textContent).toContain('조건에 맞는 제조법이 없습니다.')
  search('')
  expect(names()).toEqual(['합성 물약 노출'])
  await select('카테고리', '변환')
  await select('노출 상태', '숨김')
  expect(names()).toEqual(['합성 재료 A 노출'])
  await click('[aria-label="합성 재료 A 노출"]')
  await vi.waitFor(() => expect(names()).toEqual([]))
  await select('노출 상태', '노출 중')
  expect(names()).toEqual(['합성 재료 A 노출'])
  expect(container.textContent).toContain('연금술사 1 / 2')
})

it('번들 형식이 잘못되면 제조법을 표시하지 않는다', async () => {
  api.professionsCatalog = { ...catalog, schemaVersion: 2 }
  await render()
  expect(element('[role="alert"]').textContent).toBe('전문직업 데이터를 읽지 못했습니다.')
  expect(names()).toEqual([])
})

it('노출 설정 조회가 실패하면 모든 제조법을 숨김으로 표시하지 않는다', async () => {
  await render(async (input, init) => {
    if (new Request(input, init).url.endsWith('/api/profession-recipes')) {
      return new Response(null, { status: 500 })
    }

    return api.fetch(input, init)
  })
  expect(element('[role="alert"]').textContent).toBe('제조법 노출 설정을 읽지 못했습니다.')
  expect(names()).toEqual([])
})

it('노출 저장이 실패하면 오류를 표시하고 이전 값을 유지한다', async () => {
  await render(async (input, init) => {
    if (new Request(input, init).method === 'PATCH') {
      return new Response(null, { status: 500 })
    }

    return api.fetch(input, init)
  })
  await click('[aria-label="합성 물약 노출"]')
  await vi.waitFor(() =>
    expect(element('[role="alert"]').textContent).toBe('제조법 노출을 바꾸지 못했습니다.')
  )
  expect(element('[aria-label="합성 물약 노출"]').getAttribute('aria-checked')).toBe('false')
})
