// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ItemIcon } from './ItemIcon'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

it('아이템 ID 없이 등록한 이미지도 표시하고 URL이 없으면 ID로 아이콘을 찾는다', async () => {
  await act(async () => root.render(<ItemIcon itemId={null} src="/custom.png" rarity="epic" />))
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/custom.png')

  await act(async () => root.render(<ItemIcon itemId="card" rarity="epic" />))
  expect(container.querySelector('img')?.src).toBe('https://img-api.neople.co.kr/df/items/card')

  await act(async () => root.render(<ItemIcon itemId={null} src={null} rarity={null} />))
  expect(container.querySelector('img')).toBeNull()
  expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
})

it('등록한 이미지가 실패하면 등급과 크기를 유지하고 같은 아이템의 새 URL을 다시 표시한다', async () => {
  async function render(src: string) {
    await act(async () => root.render(<ItemIcon itemId="card" src={src} rarity="epic" size="sm" />))
  }

  await render('/first.png')
  const image = container.querySelector('img')!
  expect(image.getAttribute('src')).toBe('/first.png')
  const frame = expect.arrayContaining(['text-rarity-epic', 'size-[24px]', 'border-current'])
  expect(Array.from(image.classList)).toEqual(frame)

  await act(async () => {
    image.dispatchEvent(new Event('error'))
  })
  expect(container.querySelector('img')).toBeNull()
  expect(Array.from(container.firstElementChild!.classList)).toEqual(frame)

  await render('/second.png')
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/second.png')
})
