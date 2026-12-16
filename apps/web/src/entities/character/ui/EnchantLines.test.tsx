// @vitest-environment jsdom
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { enchantLabelsForDisplay } from '#entities/character/lib/character-equipment'
import { EnchantLines } from './EnchantLines'

function renderedLines(element: ReactElement): Element[] {
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(element), 'text/html')

  return [...doc.body.children]
}

const display = [
  { name: '올스탯', value: 90 },
  { name: '크리티컬', value: '5.0%' },
  { name: '화속성강화', value: 17 },
  { name: '최종 데미지 증가', value: '3%' }
]

it.each([
  {
    role: 'dealer' as const,
    skillLevel: null,
    main: '최종 데미지 증가 +3%, 화속성 강화 +17',
    minor: '올스탯 +90, 크리티컬 +5%'
  },
  {
    role: 'buffer' as const,
    skillLevel: 2,
    main: '버프 패시브 스킬 +2, 올스탯 +90',
    minor: '최종 데미지 증가 +3%, 화속성 강화 +17, 크리티컬 +5%'
  }
])(
  '$role 주요 옵션은 녹색 첫 줄, 부 옵션은 회색 둘째 줄에 표시한다',
  ({ role, skillLevel, main, minor }) => {
    const options = enchantLabelsForDisplay(display, skillLevel, role)
    const lines = renderedLines(<EnchantLines options={options} />)

    expect(lines.map((line) => line.textContent)).toEqual([main, minor])
    expect(lines[0]?.classList.value.split(' ')).toEqual(
      expect.arrayContaining(['block', 'text-xs', 'text-game-enchant'])
    )
    expect(lines[1]?.classList.value.split(' ')).toEqual(
      expect.arrayContaining(['block', 'text-2xs', 'text-fg-muted'])
    )
    expect(lines[1]?.classList.contains('max-sm:hidden')).toBe(false)
  }
)

it('장비 상세에서 모바일 부 옵션을 숨긴다', () => {
  const options = enchantLabelsForDisplay(display, null, 'dealer')
  const [main, minor] = renderedLines(<EnchantLines options={options} hideMinorOnMobile />)

  expect(main?.classList.contains('max-sm:hidden')).toBe(false)
  expect(minor?.classList.contains('max-sm:hidden')).toBe(true)
})

it('시뮬레이터의 부 옵션은 첫 줄과 같은 크기로 흐리게 표시한다', () => {
  const options = enchantLabelsForDisplay(display, null, 'dealer')
  const [, minor] = renderedLines(<EnchantLines options={options} variant="simulator" />)

  expect([...minor.classList]).toEqual(
    expect.arrayContaining(['block', 'text-xs', 'text-fg-subtle'])
  )
})

it('마법부여가 없으면 줄을 표시하지 않고 빈 상태가 주어지면 사용한다', () => {
  expect(renderedLines(<EnchantLines options={[]} />)).toEqual([])
  expect(renderedLines(<EnchantLines options={[]} empty={<span>—</span>} />)[0]?.textContent).toBe(
    '—'
  )
})
