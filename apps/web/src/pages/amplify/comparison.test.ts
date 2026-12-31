import { expect, it } from 'vitest'
import { type Calculation, calculateUpgrade, estimatePercentiles } from '#entities/amplify'
import { comparePlans, routeSummary } from './comparison'
import { RUSH, type TargetSlot } from './settings'

const options: Calculation = {
  kind: 'amplify',
  strategy: 'optimal',
  onBreak: 'protect',
  prices: {
    amplifyProtection: 32_000_000,
    reinforceProtection: 12_000_000,
    purifier: 160_000,
    contradiction: 82_000,
    clearCube: 50,
    harmony: 24_000,
    ryanCore: 800
  },
  reinforceBonus: { secret: true, title: true },
  amplifyRush: RUSH
}

const weapon: TargetSlot = { gear: 'weapon', kind: 'reinforce', current: 13, target: 14 }

it.each([
  { method: '일반', strategy: 'normal', onBreak: 'protect' },
  { method: '최적 루트', strategy: 'optimal', onBreak: 'protect' },
  { method: '거지증폭', strategy: 'optimal', onBreak: 'purify' }
] as const)(
  '$method에서 증폭 장비와 강화 무기의 경로 및 비용을 합산한다',
  ({ method, strategy, onBreak }) => {
    const armor: [TargetSlot, TargetSlot] = [
      { gear: 'other', kind: 'amplify', current: 10, target: 11 },
      { gear: 'other', kind: 'amplify', current: 4, target: 5 }
    ]
    const slots = [armor[0], weapon, armor[1]]
    const amplification = calculateUpgrade(armor, { ...options, strategy, onBreak })
    const reinforcement = calculateUpgrade([weapon], {
      ...options,
      strategy,
      kind: 'reinforce',
      onBreak: 'protect',
      amplifyRush: undefined
    })
    const { rows } = comparePlans(slots, options)
    const row = rows.find((candidate) => candidate.method === method)
    const routes = [amplification.routes[0], reinforcement.routes[0], amplification.routes[1]]
    const expected = {
      total: amplification.expected.total + reinforcement.expected.total,
      gold: amplification.expected.gold + reinforcement.expected.gold,
      materials: {
        ...amplification.expected.materials,
        ...reinforcement.expected.materials,
        clearCube:
          (amplification.expected.materials.clearCube ?? 0) +
          (reinforcement.expected.materials.clearCube ?? 0)
      }
    }

    expect(row?.plan).toEqual({ routes, expected, maximum: null })
    expect(row?.samples).toEqual(estimatePercentiles({ routes, expected, maximum: null }))
  }
)

it.each([10, 11])('목표가 +%i인 증폭 장비의 안전 견적은 +10까지만 집계한다', (target) => {
  const armor: TargetSlot = { gear: 'other', kind: 'amplify', current: 8, target }
  const { rows, partial } = comparePlans([weapon, armor], options)
  const safe = calculateUpgrade([{ ...armor, target: 10 }], { ...options, strategy: 'safe' })

  expect(rows.map((row) => row.method)).toEqual(
    target > 10 ? ['일반', '최적 루트', '거지증폭'] : ['일반', '최적 루트']
  )
  expect(partial).toMatchObject({ method: '안전 증폭', partial: true, plan: safe })
  expect(partial?.samples).toEqual(estimatePercentiles(safe))
})

it.each([12, 14])('강화 무기만 +%i로 올릴 때 강화 탭과 같은 견적을 표시한다', (target) => {
  const slots = [{ ...weapon, current: target - 1, target }]
  const pureReinforcement: Calculation = { ...options, kind: 'reinforce', amplifyRush: undefined }

  expect(comparePlans(slots, options)).toEqual(comparePlans(slots, pureReinforcement))
})

it('같은 방식과 단계의 경로라도 강화와 증폭은 각각 표시한다', () => {
  const slots: TargetSlot[] = [
    { gear: 'other', kind: 'amplify', current: 0, target: 1 },
    { gear: 'weapon', kind: 'reinforce', current: 0, target: 1 }
  ]
  const [normal] = comparePlans(slots, options).rows
  expect(normal.plan).not.toBeNull()
  if (normal.plan) {
    expect(routeSummary(normal.plan, slots)).toMatchObject([
      { kind: 'amplify', label: '방어구', steps: [{ range: '+1', method: 'normal' }] },
      { kind: 'reinforce', label: '무기', steps: [{ range: '+1', method: 'normal' }] }
    ])
    expect(normal.plan.maximum).toEqual(normal.plan.expected)
  }
})
