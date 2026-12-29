import { expect, it } from 'vitest'
import { formatStatValue, itemRarityOf } from './character-detail-display'

it('모르는 희귀도 이름은 등급 색 없이 둔다', () => {
  expect(itemRarityOf('태초')).toBe('primordial')
  expect(itemRarityOf('알 수 없음')).toBeNull()
})

it('능력치 문자열은 부호, 소수 자릿수, 단위를 유지하고 숫자는 세 자리까지 표시한다', () => {
  expect(formatStatValue('+12345.6000%')).toBe('+12,345.6000%')
  expect(formatStatValue(12_345.6789)).toBe('12,345.679')
  expect(formatStatValue('레벨 제한 해제')).toBe('레벨 제한 해제')
})
