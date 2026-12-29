import { expect, it } from 'vitest'
import { itemRarityOf } from './character-detail-display'

it('모르는 희귀도 이름은 등급 색 없이 둔다', () => {
  expect(itemRarityOf('태초')).toBe('primordial')
  expect(itemRarityOf('알 수 없음')).toBeNull()
})
