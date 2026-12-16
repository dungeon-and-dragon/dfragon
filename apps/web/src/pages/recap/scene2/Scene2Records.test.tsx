// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Scene2Records } from './Scene2Records'

it('긴 최초 태초 무기와 캐릭터의 이름, 날짜를 그대로 보여 주고 0인 장비 항목은 숨긴다', () => {
  const itemName = '가장 긴 모험 기록의 태초 무기 이름'.repeat(5)
  const characterName = '모험단의캐릭터이름'.repeat(5)
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    <Scene2Records
      firstPrimevalWeapon={{
        itemName,
        character: { serverId: 'cain', characterId: '1', characterName, fame: null },
        acquiredAt: '2025-03-14T16:22:00.000Z'
      }}
      equipment={{ primeval: 0, epic: 0 }}
    />
  )

  expect(container.querySelector('aside')?.textContent).toContain('최초 태초 무기')
  expect(container.querySelector('.text-display.wrap-anywhere')?.textContent).toBe(itemName)
  expect(container.querySelector('.text-base.wrap-anywhere')?.textContent).toBe(characterName)
  expect(container.querySelector('.border, .rounded-panel, [class*="bg-"], .text-right')).toBeNull()
  expect(container.querySelector('time')?.textContent).toBe('2025.03.15')
  expect(container.querySelector('aside img')?.getAttribute('src')).toBe(
    '/recap-assets/primeval-weapon.png'
  )
  expect(container.querySelector('dl')).toBeNull()
})

it('양수인 장비 종류만 순서대로 표시한다', () => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    <Scene2Records firstPrimevalWeapon={null} equipment={{ primeval: 0, epic: 1245 }} />
  )

  expect(
    Array.from(container.querySelectorAll('dt, dd'), (element) => element.textContent)
  ).toEqual(['에픽 장비', '1,245'])
})

it('태초, 에픽 장비 수를 큰 숫자로 나란히 강조한다', () => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    <Scene2Records firstPrimevalWeapon={null} equipment={{ primeval: 12, epic: 1245 }} />
  )

  expect(
    Array.from(
      container.querySelectorAll('dl.flex-wrap dd.num.text-display'),
      (node) => node.textContent
    )
  ).toEqual(['12', '1,245'])
  expect(container.querySelector('dd.text-rarity-epic')?.textContent).toBe('1,245')
})
