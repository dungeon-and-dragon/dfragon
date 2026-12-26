import { expect, it } from 'vitest'
import { shareText } from './stats-bars'

it('비율은 전체 캐릭터 수 대비 백분율을 소수 첫째 자리로 반올림해 적는다', () => {
  expect(shareText(1_078_455, 2_624_132)).toBe('41.1%')
  expect(shareText(2, 3)).toBe('66.7%')
  expect(shareText(2_624_132, 2_624_132)).toBe('100.0%')
  expect(shareText(0, 0)).toBe('0.0%')
})
