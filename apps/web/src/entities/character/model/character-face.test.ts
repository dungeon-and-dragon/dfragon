import { expect, it } from 'vitest'
import { mobilePortraitWindow, portraitAnchorOf } from './character-face'

it.each([
  ['마법사(여)', 98, 121],
  ['아처', 91, 111],
  ['거너(남)', 98, 74]
] as const)('%s 모바일 초상화는 해당 체형의 얼굴 중앙을 기준으로 자른다', (job, x, y) => {
  const face = mobilePortraitWindow(job)!
  expect(face.x + face.width / 2).toBe(x)
  expect(face.y + face.height / 2).toBe(y)
  expect(face.width).toBe(face.height)
})

it('모바일 전용 체형 보정은 캡처 검색의 얼굴 비교 위치를 바꾸지 않는다', () => {
  expect(mobilePortraitWindow('크리에이터')).toEqual(mobilePortraitWindow('마법사(여)'))
  expect(mobilePortraitWindow('다크나이트')).toEqual(mobilePortraitWindow('귀검사(남)'))
  expect(mobilePortraitWindow('제국기사')).not.toBeNull()
  for (const job of ['크리에이터', '다크나이트', '제국기사']) {
    expect(portraitAnchorOf(job)).toBeNull()
  }
})

it('직업을 모르거나 얼굴 위치가 없는 직업은 기존 구도를 쓴다', () => {
  expect(mobilePortraitWindow(null)).toBeNull()
  expect(mobilePortraitWindow('미등록 직업')).toBeNull()
})
