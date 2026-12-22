import { expect, it } from 'vitest'
import { tablePortraitWindow, portraitAnchorOf } from './character-face'

it.each([
  ['마법사(여)', 98, 121],
  ['아처', 91, 111],
  ['거너(남)', 98, 74]
] as const)('%s 캐릭터 표 초상화는 해당 체형의 얼굴 중앙을 기준으로 자른다', (job, x, y) => {
  const face = tablePortraitWindow(job)!
  expect(face.x + face.width / 2).toBe(x)
  expect(face.y + face.height / 2).toBe(y)
  expect([face.width, face.height]).toEqual([40, 40])
})

it('캐릭터 표의 체형 보정은 캡처 검색의 얼굴 비교 위치를 바꾸지 않는다', () => {
  expect(tablePortraitWindow('크리에이터')).toEqual(tablePortraitWindow('마법사(여)'))
  expect(tablePortraitWindow('다크나이트')).toEqual(tablePortraitWindow('귀검사(남)'))
  expect(tablePortraitWindow('제국기사')).not.toBeNull()
  for (const job of ['크리에이터', '다크나이트', '제국기사']) {
    expect(portraitAnchorOf(job)).toBeNull()
  }
})

it('직업을 모르거나 얼굴 위치가 없는 직업은 기존 구도를 쓴다', () => {
  expect(tablePortraitWindow(null)).toBeNull()
  expect(tablePortraitWindow('미등록 직업')).toBeNull()
})
