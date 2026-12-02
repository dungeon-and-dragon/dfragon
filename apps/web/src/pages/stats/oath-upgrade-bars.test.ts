import { expect, it } from 'vitest'
import type { ItemStats } from '#entities/ranking'
import { oathUpgradeGroupsOf } from './oath-upgrade-bars'

function statsOf(oathUpgrades: ItemStats['oathUpgrades']): ItemStats {
  return { computedAt: '2026-12-02T00:00:00.000Z', sampleSize: 100, slots: [], oathUpgrades }
}

function countsOf(stats: ItemStats) {
  return oathUpgradeGroupsOf(stats).map(({ legend, steps }) => ({
    legend: legend.map(({ name }) => name),
    steps: steps.map(({ name, segments }) => [name, segments.map(({ value }) => value)])
  }))
}

it('1~4단계와 5단계부터는 범례를 나누고, 선택지는 응답 순서와 관계없이 범례 순서로 세며 아무도 고르지 않은 선택지는 0이다', () => {
  const stats = statsOf([
    {
      step: 5,
      options: [
        { name: '숭고한 동행', count: 30 },
        { name: '이어진 걸음', count: 10 }
      ]
    },
    {
      step: 1,
      options: [
        { name: '고요한 호흡', count: 40 },
        { name: '강인한 통찰', count: 50 },
        { name: '깨어난 서약', count: 5 }
      ]
    },
    { step: 2, options: [{ name: '포용의 권능', count: 60 }] }
  ])

  expect(countsOf(stats)).toEqual([
    {
      legend: ['최종 데미지', '쿨타임 감소', '서약 포인트'],
      steps: [
        ['첫 번째 진의', [50, 40, 5]],
        ['두 번째 진의', [60, 0, 0]]
      ]
    },
    {
      legend: ['이동속도', '범위', '방어력'],
      steps: [['다섯 번째 진의', [10, 30, 0]]]
    }
  ])
})

it('게임에 없는 선택지 이름은 세지 않고, 그런 선택지만 있는 단계는 그리지 않는다', () => {
  const stats = statsOf([
    {
      step: 1,
      options: [
        { name: '강인한 통찰', count: 20 },
        { name: '합성 선택지', count: 7 }
      ]
    },
    { step: 2, options: [{ name: '합성 선택지', count: 9 }] }
  ])

  expect(countsOf(stats)).toEqual([
    {
      legend: ['최종 데미지', '쿨타임 감소', '서약 포인트'],
      steps: [['첫 번째 진의', [20, 0, 0]]]
    }
  ])
  expect(oathUpgradeGroupsOf(statsOf([]))).toEqual([])
})
