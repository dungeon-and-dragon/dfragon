// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dungeonLifeFixture } from './api/catalog.fixture'
import { DungeonLifeView } from './DungeonLifeView'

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

async function mount(mobile = false) {
  if (mobile) {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
    )
  }

  await act(async () => root.render(<DungeonLifeView catalog={dungeonLifeFixture} />))
}

async function click(name: string, within: ParentNode = container) {
  const button = [...within.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === name
  )

  expect(button, name).toBeDefined()
  await act(async () => button?.click())
}

function detail(): HTMLElement {
  const region = document.querySelector<HTMLElement>('[aria-label="아이템 상세"], [role="dialog"]')

  if (!region) {
    throw new Error('아이템 상세가 없습니다.')
  }

  return region
}

function cropRows(): string[][] {
  return [...container.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('th, td')].map((cell) => cell.textContent)
  )
}

it('작물별 씨앗값과 순이익을 계산하고 동률은 재배 시간이 짧은 순으로 표시한다', async () => {
  await mount()

  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
    '작물 효율'
  )
  expect(cropRows()).toEqual([
    ['별콩', '12씰', '4씰', '5분', '2P', '14씰', '10씰', '5씰'],
    ['달콩', '12씰', '4씰', '8분 20초', '2P', '14씰', '10씰', '5씰']
  ])

  await click('작물')

  expect(cropRows().map(([name]) => name)).toEqual(['달콩', '별콩'])
  expect(container.querySelector('th[aria-sort="ascending"]')?.textContent).toBe('작물')
})

it('제작법의 재료, 사용처, 제작서 판매처를 왕복한다', async () => {
  await mount()
  await click('재료')

  expect(detail().textContent).toContain('Lv. 2 이상')
  expect(detail().textContent).toContain('계정당 1개')
  expect(detail().textContent).toContain('20씰')

  const ingredient = [...detail().querySelectorAll('button')].find((button) =>
    button.textContent?.includes('달 조각')
  )

  expect(ingredient?.textContent).toContain('× 2')
  expect(ingredient?.querySelector('.text-rarity-rare')?.textContent).toBe('달 조각')
  await act(async () => ingredient?.click())

  expect(detail().querySelector('h2 .text-rarity-rare')?.textContent).toBe('달 조각')
  await click('비비 상점', detail())

  expect(detail().textContent).toContain('8씰')
  expect(detail().textContent).toContain('계정당 매일 5개')
  await click('도감에서 보기', detail())
  await click('빛나는 실', detail())
  await click('데이', detail())

  expect(detail().querySelector('h2 .text-rarity-uncommon')?.textContent).toBe('빛나는 실 제작서')
  await click('제작법 보기', detail())

  expect(detail().querySelector('h2')?.textContent).toBe('빛나는 실')
})

it('모바일에서 동률 작물을 보고 소모품 상세를 닫아 목록으로 돌아간다', async () => {
  await mount(true)

  expect(cropRows()).toEqual([
    ['별콩', '4씰12씰', '5분2P', '14씰10씰', '5씰'],
    ['달콩', '4씰12씰', '8분 20초2P', '14씰10씰', '5씰']
  ])

  await click('소모품')
  expect(document.querySelector('[role="dialog"]')).toBeNull()

  await click('달빛 수프')

  expect(detail().querySelector('h2 .text-rarity-unique')?.textContent).toBe('달빛 수프')
  expect(detail().textContent).toContain('HP 회복25%5초')
  expect(detail().textContent).toContain('회복 아이템과 공유, 12초')

  await click('닫기', detail())
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())

  expect(container.querySelector('[aria-label="달빛 수프"]')?.getAttribute('aria-pressed')).toBe(
    'true'
  )
})

async function searchByName(query: string) {
  const field = container.querySelector<HTMLInputElement>('input[type="search"]')
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

  expect(field).not.toBeNull()
  await act(async () => {
    setValue?.call(field, query)
    field?.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

it('옷을 입는 NPC로 검색할 때 판매 NPC 이름만 일치하는 옷은 제외한다', async () => {
  await mount()
  await click('옷')
  await searchByName('에이')
  expect(container.querySelector('[aria-label="별빛 망토"]')).not.toBeNull()

  await searchByName('셀린')
  expect(container.querySelector('[aria-label="별빛 망토"]')).toBeNull()
  expect(container.querySelector('[aria-label="아이템 상세"]')).toBeNull()

  await click('NPC 상점')
  await searchByName('셀린')
  expect(container.querySelector('[aria-label="별빛 망토 제작서"]')).not.toBeNull()
})

it('검색 결과가 없으면 목록과 상세의 이전 아이템을 지운다', async () => {
  await mount()
  await click('옷')
  await searchByName('없는 이름')
  expect(container.textContent).toContain('검색 결과가 없습니다.')
  expect(container.querySelector('[aria-label="아이템 상세"]')).toBeNull()
  expect(container.querySelector('[aria-label="별빛 망토"]')).toBeNull()
})
