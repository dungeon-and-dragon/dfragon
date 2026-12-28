import { expect, it } from 'vitest'
import { catalog, crystal, potion, scroll } from '#entities/profession/api/professions.fixture'
import { recipeDisplayName } from './recipePresentation'

it('일반 제작은 제조법 이름 대신 완제품 이름을 표시한다', () => {
  const recipe = { ...potion, name: '달빛 물약 제조법' }

  expect(recipeDisplayName(recipe, catalog.items)).toBe('달빛 물약')
})

it('변환은 원재료로 구분하고 결과물이 정해지지 않은 주문서는 이름을 유지한다', () => {
  expect(recipeDisplayName(crystal, catalog.items)).toBe('달빛 꽃잎 → 푸른 결정 변환')
  expect(recipeDisplayName(scroll, catalog.items)).toBe('레어 주문서')
})
