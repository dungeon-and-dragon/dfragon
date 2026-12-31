import { expect, it } from 'vitest'
import { type Calculation, calculateUpgrade, type Slot } from '#entities/amplify'
import { RUSH } from './settings'

const slots: Slot[] = [
  { gear: 'weapon', current: 0, target: 10 },
  { gear: 'other', current: 0, target: 10 }
]

it('증폭 이벤트는 안전 증폭의 초기 성공률만 바꾸고 실패 보정과 1회 비용은 유지한다', () => {
  const options: Calculation = { kind: 'amplify', strategy: 'safe', prices: { harmony: 24000 } }
  const usual = calculateUpgrade(slots, options)
  const rush = calculateUpgrade(slots, { ...options, amplifyRush: RUSH })
  for (const [index, route] of rush.routes.entries()) {
    expect(route.map((step) => step.attempt)).toEqual(
      usual.routes[index].map((step) => step.attempt)
    )
    expect(route.map((step) => step.chances)).toEqual([
      [100],
      [100],
      [100],
      [100],
      [100],
      [100],
      [100],
      [60, 65, 70, 75, 80, 85, 90, 95, 100],
      [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100],
      [40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]
    ])
  }
})

it('증폭 이벤트는 일반 증폭의 성공률과 1회 비용을 바꾸지 않는다', () => {
  const options: Calculation = {
    kind: 'amplify',
    strategy: 'normal',
    prices: { contradiction: 82000 }
  }
  const usual = calculateUpgrade(slots, options)
  const rush = calculateUpgrade(slots, { ...options, amplifyRush: RUSH })
  expect(rush).toEqual(usual)
})
