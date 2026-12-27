// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { raritySolidClasses, rarityTextClasses } from '#entities/character'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { soulPricesFixture } from './api/soul-prices.fixture'
import { SOUL_PRICES_URL, soulPricesHandlers } from './api/soul-prices.handlers'
import { SoulPriceBox } from './SoulPriceBox'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function render(): Promise<void> {
  return act(async () =>
    root.render(
      <TestQueryClient>
        <SoulPriceBox />
      </TestQueryClient>
    )
  )
}

function settled(): Promise<void> {
  return vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

function bodyRows(): string[][] {
  return [...container.querySelectorAll('tbody tr:not([aria-hidden])')].map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '')
  )
}

it('아이콘 옆에 소울 결정 이름을 등급색으로 표시하고 계시 1개와 헬 1판에 필요한 49개 가격을 각각 반올림한다', async () => {
  server.use(soulPricesHandlers.prices)
  await render()
  await settled()

  expect([...container.querySelectorAll('thead th')].map((cell) => cell.textContent)).toEqual([
    '',
    '가격',
    '1개당 가격',
    '헬 1판당 가격 (49개)'
  ])
  expect(bodyRows()).toEqual([
    ['레어 소울 결정', '1,250', '625', '30,625'],
    ['유니크 소울 결정', '3,000', '750', '36,750'],
    ['레전더리 소울 결정', '41,000', '1,367', '66,967'],
    ['에픽 소울 결정', '140,000', '1,556', '76,222'],
    ['태초 소울 결정', '2,000,000', '2,000', '98,000'],
    ['광휘의 소울 결정', '52,000', '1,300', '63,700']
  ])
  const iconCells = [...container.querySelectorAll('tbody tr td:first-child')]
  expect(iconCells.map((cell) => cell.querySelector('span > span')?.className)).toEqual([
    rarityTextClasses.rare,
    rarityTextClasses.unique,
    rarityTextClasses.legendary,
    rarityTextClasses.epic,
    rarityTextClasses.primordial,
    rarityTextClasses.legendary
  ])
  for (const cell of iconCells) {
    expect(cell.querySelector('[title]')).toBeNull()
    expect(cell.querySelector('img')?.getAttribute('alt')).toBe('')
  }
  expect(iconCells[0]?.querySelector('img')?.getAttribute('src')).toBe(
    'https://img-api.neople.co.kr/df/items/c4816db14d145416921f0210063cb014'
  )
  expect(iconCells[0]?.querySelector('img')?.classList).toContain(raritySolidClasses.rare)
})

it('매물과 아이콘이 없어도 결정 이름을 표시하고 세 가격은 -로 둔다', async () => {
  server.use(
    http.get(SOUL_PRICES_URL, () =>
      HttpResponse.json({
        crystals: [
          {
            itemId: null,
            itemName: '태초 소울 결정',
            itemRarity: null,
            unitPrice: null,
            revelationCount: 1000
          }
        ]
      })
    )
  )
  await render()
  await settled()

  expect(bodyRows()).toEqual([['태초 소울 결정', '-', '-', '-']])
  const iconCell = container.querySelector('tbody tr td:first-child')
  expect(iconCell?.querySelector('img')).toBeNull()
})

it('받는 중에는 아이콘, 이름과 세 가격에 맞춰 스켈레톤 6행을 그린다', async () => {
  server.use(soulPricesHandlers.loading)
  await render()

  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  const rows = container.querySelectorAll('tbody tr[aria-hidden="true"]')
  expect(rows).toHaveLength(6)
  for (const row of rows) {
    expect(row.querySelector('td:first-child .skeleton')).not.toBeNull()
    expect(row.querySelectorAll('td')).toHaveLength(4)
    for (const cell of row.querySelectorAll('td')) {
      expect(cell.querySelector('.skeleton-text')).not.toBeNull()
    }
  }
  expect(bodyRows()).toHaveLength(0)
})

it('조회에 실패하면 오류 문구 한 줄을 둔다', async () => {
  server.use(soulPricesHandlers.failure)
  await render()
  await settled()

  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    soulPricesFixture.failureMessage
  )
  expect(container.querySelector('table')).toBeNull()
})

it('응답 모양이 다르면 표 대신 오류 문구를 둔다', async () => {
  server.use(
    http.get(SOUL_PRICES_URL, () =>
      HttpResponse.json({ crystals: [{ itemName: '레어 소울 결정', unitPrice: '1000' }] })
    )
  )
  await render()
  await settled()

  expect(container.querySelector('[role="alert"]')).not.toBeNull()
  expect(container.querySelector('table')).toBeNull()
})
