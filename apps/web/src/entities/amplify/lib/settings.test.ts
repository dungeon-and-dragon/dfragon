import { expect, it } from 'vitest'
import { calculateUpgrade } from './calculate'
import { eventRules, parseSettings, serializeSettings, type Settings } from './settings'

const defaults: Settings = {
  kind: 'amplify',
  slots: [{ gear: 'other', current: 0, target: 10 }],
  preset: 'normal'
}

it('직접 입력한 한 부위의 종류와 단계, 프리셋을 URL로 공유한다', () => {
  const settings: Settings = {
    kind: 'reinforce',
    slots: [{ gear: 'weapon', current: 4, target: 5 }],
    preset: 'normal'
  }
  expect(parseSettings(serializeSettings(settings), defaults)).toEqual(settings)
  const rush = { ...defaults, preset: 'amplifyRush' } as const
  expect(parseSettings(serializeSettings(rush), defaults)).toEqual(rush)
})

it('기존 커스텀 링크에서 장비 정보만 보존하고 임의 할인과 확률은 제거한다', () => {
  const legacy =
    'slot=weapon:3:5&preset=custom&discountPercent:normal:5=20&chancePoints:safe:6=0.0000001'
  const restored = parseSettings(legacy, { ...defaults, preset: 'amplifyRush' })
  expect(restored).toEqual({ ...defaults, slots: [{ gear: 'weapon', current: 3, target: 5 }] })
  expect(serializeSettings(restored)).toBe('kind=amplify&preset=normal&slot=weapon%3A3%3A5')
})

it('여러 부위 입력, 잘못된 단계, 알 수 없는 프리셋은 기본값으로 돌린다', () => {
  for (const slot of [
    'weapon:4:3',
    'other:2:16',
    'weapon:0:1.5',
    'unknown:0:2',
    'other:-1:3',
    '',
    'weapon:1:12&slot=other:0:4'
  ]) {
    expect(parseSettings(`kind=x&slot=${slot}&preset=x`, defaults)).toEqual(defaults)
  }
})

it('증폭 이벤트는 외부에서 전달한 규칙만 증폭에 적용한다', () => {
  const rush = { ...defaults, preset: 'amplifyRush' } as const
  const rules = { discountPercent: { safe: { 5: 10 } }, chancePoints: { safe: { 5: 30 } } }
  expect(() => eventRules(rush)).toThrow('amplifyRush')
  expect(eventRules(defaults, rules)).toBeUndefined()
  expect(eventRules({ ...rush, kind: 'reinforce' }, rules)).toBeUndefined()
  const result = calculateUpgrade([{ gear: 'other', current: 4, target: 5 }], {
    kind: 'amplify',
    strategy: 'safe',
    prices: { harmony: 1 },
    amplifyRush: eventRules(rush, rules)
  })
  expect(result.expected.gold).toBe(441675)
  expect(result.expected.materials.harmony).toBe(46)
})
