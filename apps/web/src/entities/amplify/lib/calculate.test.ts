import { expect, it } from 'vitest'
import { calculateUpgrade, compareTicket, contradictionPrice, type Calculation } from './calculate'
import { estimatePercentiles } from './distribution'
import type { Slot } from './rules'

function other(current: number, target: number): Slot {
  return { gear: 'other', current, target }
}

function weapon(current: number, target: number): Slot {
  return { gear: 'weapon', current, target }
}

const safeAmplify: Calculation = { kind: 'amplify', strategy: 'safe', prices: { harmony: 0 } }
const reinforce: Calculation = {
  kind: 'reinforce',
  strategy: 'normal',
  prices: { clearCube: 0, ryanCore: 0 }
}

const amplify: Calculation = {
  kind: 'amplify',
  strategy: 'normal',
  prices: { contradiction: 20, amplifyProtection: 500, purifier: 40 },
  onBreak: 'protect'
}
const guaranteed = { chance: 100, eligible: true, failureLevel: null }
const allBonuses = { costume: true, secret: true, title: true }

it('일반 증폭은 +4까지 확정이고 강화 보너스에 영향을 받지 않는다', () => {
  const options = { ...amplify, reinforceBonus: allBonuses }
  const result = calculateUpgrade([other(0, 4)], options)
  expect(result.expected).toEqual({
    gold: 1034880,
    total: 1035080,
    materials: { contradiction: 10 }
  })
  expect(result.maximum).toEqual(result.expected)
  const fifth = calculateUpgrade([other(4, 5)], options)
  expect(fifth.expected.total).toBeCloseTo(1.25 * (258720 + 5 * 20) + 0.25 * (258720 + 4 * 20))
  expect(fifth.expected.materials.contradiction).toBeCloseTo(7.25)
  expect(fifth.maximum).toBeNull()
})

it('일반 +8 증폭에 실패하면 +4로 하락해 +5부터 세 단계를 복구한다', () => {
  const result = calculateUpgrade([other(7, 8)], {
    ...amplify,
    amplifyRush: { discountPercent: {}, chancePoints: { normal: { 5: 20, 6: 30, 7: 40 } } }
  })
  const expectedAttempts = 1 / 0.7 + 3 * (0.3 / 0.7)
  expect(result.expected.gold).toBeCloseTo(258720 * expectedAttempts)
  expect(result.expected.materials.contradiction).toBeCloseTo((8 + 0.3 * (5 + 6 + 7)) / 0.7)
})

it('일반 증폭은 모든 단계에서 부위별 골드와 목표 단계만큼의 모순의 결정체를 쓴다', () => {
  const result = calculateUpgrade([weapon(0, 15), other(0, 15)], amplify)
  for (const [index, gold] of [739200, 258720].entries()) {
    expect(result.routes[index]).toHaveLength(15)
    for (const [i, step] of result.routes[index].entries()) {
      expect(step.attempt).toEqual({
        gold,
        total: gold + (i + 1) * 20,
        materials: { contradiction: i + 1 }
      })
    }
  }
})

it('안전 증폭은 무기와 다른 부위의 비용을 구분하고 +10에서 15번째에 확정된다', () => {
  const result = calculateUpgrade([other(0, 10)], safeAmplify)
  expect(result.maximum).toEqual({ gold: 98413795, total: 98413795, materials: { harmony: 9266 } })
  expect(result.routes[0].at(-1)?.chances).toEqual([
    30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100
  ])
  const fifth = calculateUpgrade([weapon(4, 5)], { ...safeAmplify, reinforceBonus: allBonuses })
  expect(fifth.expected.gold).toBeCloseTo(876652 * (1 + 0.3 + 0.06 + 0.006))
  expect(fifth.maximum?.materials.harmony).toBe(220)
  expect(() => calculateUpgrade([weapon(10, 11)], safeAmplify)).toThrow('safe:weapon:11')
})

it('안전 강화는 무기 전용이고 외부 보너스 없이 선계 변경값으로 천장을 계산한다', () => {
  const safe = { ...reinforce, strategy: 'safe', reinforceBonus: allBonuses } as const
  const result = calculateUpgrade([weapon(0, 12)], safe)
  expect(result.maximum).toEqual({
    gold: 311862177,
    total: 311862177,
    materials: { ryanCore: 103076 }
  })
  expect(result.routes[0][10].chances.slice(0, 2)).toEqual([10, 12])
  expect(result.routes[0][11].chances.slice(0, 2)).toEqual([6, 8])
  expect(result.routes[0][11].chances).toHaveLength(48)
  expect(() => calculateUpgrade([other(0, 1)], safe)).toThrow('safe:other:1')
  expect(() => calculateUpgrade([weapon(12, 13)], safe)).toThrow('safe:weapon:13')
})

it('일반 강화는 +10까지 수치를 유지하고 일반 강화에만 입력한 보너스를 적용한다', () => {
  const result = calculateUpgrade([other(9, 10)], reinforce)
  expect(result.expected.gold).toBeCloseTo(443250 / 0.3)
  expect(result.expected.materials.clearCube).toBeCloseTo(100 / 0.3)
  const bonus = calculateUpgrade([weapon(9, 10)], {
    ...reinforce,
    reinforceBonus: allBonuses,
    amplifyRush: { discountPercent: { normal: { 10: 100 } }, chancePoints: { normal: { 10: 100 } } }
  })
  expect(bonus.expected.gold).toBeCloseTo(531900 / 0.33)
})

it('일반 강화 코스튬, 강화의 비밀, 칭호는 각각 1%p씩 최대 100%까지 더한다', () => {
  for (const [reinforceBonus, chance] of [
    [{}, 14],
    [{ costume: true }, 15],
    [{ secret: true }, 15],
    [{ title: true }, 15],
    [{ costume: true, secret: true }, 16],
    [{ secret: true, title: true }, 16],
    [{ costume: true, title: true }, 16],
    [allBonuses, 17]
  ] as const) {
    const result = calculateUpgrade([weapon(12, 13)], {
      ...reinforce,
      reinforceBonus,
      onBreak: 'protect',
      prices: { clearCube: 0, reinforceProtection: 0 }
    })
    expect(result.routes[0][0].chances).toEqual([chance])
  }
  const options = { ...reinforce, reinforceBonus: allBonuses }
  expect(calculateUpgrade([weapon(3, 4)], options).routes[0][0].chances).toEqual([100])
  const [eleventh, twelfth] = calculateUpgrade([weapon(10, 12)], options).routes[0]
  expect(eleventh.chances.slice(0, 3)).toEqual([28, 29, 30])
  expect(twelfth.chances.slice(0, 3)).toEqual([18, 19, 20])
  expect(eleventh.chances).toHaveLength(73)
  expect(twelfth.chances).toHaveLength(83)
  const ticket = compareTicket(weapon(4, 5), options, 5, 0, {
    eligible: true,
    chance: 90,
    failureLevel: 4
  })
  expect(ticket.breakEven).toBeCloseTo((0.9 * 354600) / 0.83)
})

it('무기 +12 도전 실패 후 +9부터 복구할 때 +11 보정은 새로 시작하고 +12 보정은 이어진다', () => {
  const result = calculateUpgrade([weapon(11, 12)], reinforce)
  const eighth = 460980 / 0.5
  const ninth = 496440 / 0.4
  const tenth = 531900 / 0.3
  // 각 단계에서 n번 연속 실패할 확률을 n=0부터 확정 직전까지 합한 시도 횟수다.
  const tries11 = 3.649712824559311
  const tries12 = 5.357723926863161
  const eleventh = 531900 * tries11 + (tries11 - 1) * (eighth + ninth + tenth)
  const recovery = ninth + tenth + eleventh
  const expected = 886500 * tries12 + (tries12 - 1) * recovery
  expect(result.expected.gold).toBeCloseTo(expected)
  expect(result.maximum).toBeNull()
})

it('무기 외 +11 강화 실패는 보호권 또는 대체 장비를 소비하고 +0부터 다시 시도한다', () => {
  const prices = { clearCube: 0, reinforceProtection: 300, replacement: 50 }
  const protectedResult = calculateUpgrade([other(10, 11)], {
    ...reinforce,
    prices,
    onBreak: 'protect'
  })
  const reset =
    4 * 147750 +
    295500 / 0.8 +
    325050 / 0.7 +
    354600 / 0.6 +
    384150 / 0.5 +
    413700 / 0.4 +
    443250 / 0.3
  expect(protectedResult.expected.total).toBeCloseTo(4 * 443250 + 3 * (300 + reset))
  expect(protectedResult.expected.materials.reinforceProtection).toBeCloseTo(3)
  const replaced = calculateUpgrade([other(10, 11)], { ...reinforce, prices, onBreak: 'replace' })
  expect(replaced.expected.total).toBeCloseTo(protectedResult.expected.total - 750)
})

it('거지증폭은 +10까지 동일하고 +11부터 파괴마다 정화서 한 장과 재시작 비용이 든다', () => {
  const purify = { ...amplify, onBreak: 'purify' } as const
  const ten = calculateUpgrade([other(0, 10)], amplify)
  expect(calculateUpgrade([other(0, 10)], purify).expected).toEqual(ten.expected)
  const result = calculateUpgrade([other(10, 11)], purify)
  expect(result.expected.total).toBeCloseTo(
    2.5 * (258720 + 11 * 20) + 1.5 * (40 + ten.expected.total)
  )
  expect(result.expected.materials.purifier).toBeCloseTo(1.5)
  expect(result.expected.materials.amplifyProtection).toBeUndefined()
  expect(calculateUpgrade([other(10, 11)], amplify).expected.total).toBeCloseTo(
    result.expected.total + 690
  )
})

it('모순의 결정체 단가가 오르면 무기 외 +4 최적 경로가 일반에서 안전으로 바뀐다', () => {
  const options: Calculation = {
    ...amplify,
    strategy: 'optimal',
    prices: { contradiction: 28000, harmony: 0 }
  }
  const low = calculateUpgrade([other(3, 4)], options)
  const high = calculateUpgrade([other(3, 4)], {
    ...options,
    prices: { contradiction: 30000, harmony: 0 }
  })
  expect(low.routes[0][0].method).toBe('normal')
  expect(low.expected.total).toBe(370720)
  expect(high.routes[0][0].method).toBe('safe')
  expect(high.expected.total).toBe(371360)
})

it('모순의 결정체 직접 구매와 무색 큐브 조각 1000개를 비교하고 0원과 단가 누락을 구분한다', () => {
  expect(contradictionPrice({ contradiction: 900, clearCube: 1 })).toEqual({
    direct: 900,
    fromCubes: 1000,
    unitPrice: 900,
    source: 'direct'
  })
  expect(contradictionPrice({ contradiction: 1000, clearCube: 1 })).toEqual({
    direct: 1000,
    fromCubes: 1000,
    unitPrice: 1000,
    source: 'equal'
  })
  expect(contradictionPrice({ contradiction: 1001, clearCube: 1 })).toEqual({
    direct: 1001,
    fromCubes: 1000,
    unitPrice: 1000,
    source: 'clearCube'
  })
  expect(contradictionPrice({ contradiction: 0, clearCube: null })).toEqual({
    direct: 0,
    fromCubes: null,
    unitPrice: 0,
    source: 'direct'
  })
  expect(contradictionPrice({ clearCube: 0 })).toEqual({
    direct: null,
    fromCubes: 0,
    unitPrice: 0,
    source: 'clearCube'
  })
  expect(contradictionPrice({ contradiction: null })).toEqual({
    direct: null,
    fromCubes: null,
    unitPrice: null,
    source: null
  })
  expect(() => calculateUpgrade([other(0, 1)], { ...amplify, prices: {} })).toThrow('contradiction')
})

it('무색 큐브 조각으로 조달하면 평균, 백분위와 증폭권 비교에 같은 수량과 단가를 쓴다', () => {
  const options = { ...amplify, prices: { contradiction: 2500, clearCube: 2 } }
  const result = calculateUpgrade([other(4, 5)], options)
  expect(result.expected).toEqual({ gold: 388080, total: 402580, materials: { clearCube: 7250 } })
  const distribution = estimatePercentiles(result)
  expect(distribution.materials.contradiction).toBeUndefined()
  expect(distribution.materials.clearCube?.[98]).toBe(23000)
  expect(distribution.total[98]).toBe(1339600)
  expect(compareTicket(other(4, 5), options, 5, 2000, guaranteed).saving).toBe(400580)
  const tied = calculateUpgrade([other(0, 1)], {
    ...amplify,
    prices: { contradiction: 1000, clearCube: 1 }
  })
  expect(tied.expected).toEqual({ gold: 258720, total: 259720, materials: { contradiction: 1 } })
})

it('무색 큐브 조각으로 조달하면 일반 증폭이 안전 증폭보다 저렴해질 수 있다', () => {
  const options: Calculation = {
    ...amplify,
    strategy: 'optimal',
    prices: { contradiction: 30000, harmony: 0, clearCube: 28 }
  }
  const result = calculateUpgrade([other(3, 4)], options)
  expect(result.routes[0][0].method).toBe('normal')
  expect(result.expected).toEqual({ gold: 258720, total: 370720, materials: { clearCube: 4000 } })
})

it('최적 경로는 하락 복구 비용과 시세를 포함해 단계마다 비교한다', () => {
  const options: Calculation = {
    ...amplify,
    strategy: 'optimal',
    prices: { contradiction: 45000, harmony: 0 }
  }
  const result = calculateUpgrade([other(2, 5)], options)
  expect(result.routes[0].map((step) => step.method)).toEqual(['safe', 'safe', 'safe'])
  expect(result.expected.total).toBeCloseTo(310860 + 371360 + 490750 * 1.366)
  const mixed = calculateUpgrade([other(2, 5)], {
    ...options,
    prices: { contradiction: 20000, harmony: 0 }
  })
  expect(mixed.routes[0].map((step) => step.method)).toEqual(['safe', 'normal', 'normal'])
  expect(mixed.expected.total).toBeCloseTo(310860 + 338720 + 1.25 * 358720 + 0.25 * 338720)
  expect(compareTicket(other(2, 10), options, 4, 300000, guaranteed)).toEqual({
    breakEven: 682220,
    saving: 382220
  })
  expect(compareTicket(weapon(0, 12), reinforce, 4, 800000, guaranteed).saving).toBe(-90800)
})

it('90% +7 증폭권 한 장에 실패해 원래 단계에서 안전 증폭을 이어 가면 성공할 때만 비용을 아낀다', () => {
  const ticket = { chance: 90, eligible: true, failureLevel: 0 }
  const result = compareTicket(other(0, 7), safeAmplify, 7, 4500000, ticket)
  expect(result.breakEven).toBeCloseTo(4134796.23816)
  expect(result.saving).toBeCloseTo(-365203.76184)
  const certain = compareTicket(other(0, 7), safeAmplify, 7, 4500000, guaranteed)
  expect(certain.saving).toBeCloseTo(94218.0424)
})

it('실패 시 단계가 떨어지는 권종은 원래 단계까지 복구할 비용도 차감한다', () => {
  const ticket = { chance: 50, eligible: true, failureLevel: 1 }
  const result = compareTicket(other(2, 4), safeAmplify, 4, 100000, ticket)
  expect(result.breakEven).toBe((310860 + 371360 - 250360) / 2)
})

it('사용할 수 없거나 확률과 실패 단계가 잘못된 권종은 비교하지 않는다', () => {
  const ticket = { chance: 90, eligible: true, failureLevel: 2 }
  for (const invalid of [
    { eligible: false },
    { chance: 0 },
    { chance: 101 },
    { chance: NaN },
    { failureLevel: null },
    { failureLevel: 3 },
    { failureLevel: -1 },
    { failureLevel: 1.5 }
  ]) {
    expect(() =>
      compareTicket(other(2, 4), safeAmplify, 4, 100000, { ...ticket, ...invalid })
    ).toThrow(RangeError)
  }
})

it('파괴 처리, 재료 단가가 없거나 단계나 부위 수가 범위를 벗어나면 계산을 중단한다', () => {
  expect(() => calculateUpgrade([other(10, 11)], reinforce)).toThrow('onBreak')
  expect(() => calculateUpgrade([other(0, 1)], { ...safeAmplify, prices: {} })).toThrow('harmony')
  expect(() => calculateUpgrade([other(0, 1)], { ...safeAmplify, strategy: 'optimal' })).toThrow(
    'contradiction'
  )
  expect(() => calculateUpgrade([other(0, 16)], amplify)).toThrow('slots')
  expect(() => calculateUpgrade(Array(13).fill(other(0, 1)), amplify)).toThrow('slots')
})

it('일반 강화의 단일 단계 분포가 기하 분포의 백분위와 일치한다', () => {
  const result = calculateUpgrade([other(7, 8)], reinforce)
  const distribution = estimatePercentiles(result)
  expect(distribution.total[49]).toBe(384150)
  expect(distribution.total[50]).toBe(2 * 384150)
  expect(distribution.materials.clearCube?.[98]).toBe(7 * 80)
})

it('일반 +5 증폭 네 부위의 모든 백분위가 네 번 성공하기까지의 실패 횟수 분포와 일치한다', () => {
  const result = calculateUpgrade(Array<Slot>(4).fill(other(4, 5)), {
    ...amplify,
    prices: { contradiction: 50000, clearCube: 60 }
  })
  const distribution = estimatePercentiles(result)
  // 실패가 k번이면 마지막 성공 앞에 성공 3번과 실패 k번을 배치한다.
  const cumulative: number[] = []
  let probability = 0
  for (let k = 0; probability < 0.99; k++) {
    const combinations = ((k + 1) * (k + 2) * (k + 3)) / 6
    probability += combinations * 0.8 ** 4 * 0.2 ** k
    cumulative.push(probability)
  }
  const failures = Array.from({ length: 99 }, (_, i) =>
    cumulative.findIndex((p) => p >= (i + 1) / 100)
  )
  expect(distribution.total).toEqual(failures.map((k) => 4 * 508720 + k * 967440))
  expect(distribution.gold).toEqual(failures.map((k) => (4 + 2 * k) * 258720))
  expect(distribution.materials.contradiction).toEqual(failures.map((k) => 20 + 9 * k))
})

it('안전 증폭 두 부위에서 첫 성공 확률의 곱이 49%이고 다음 시도에는 보정이 붙는다', () => {
  const { total } = estimatePercentiles(calculateUpgrade([other(4, 5), other(4, 5)], safeAmplify))
  // 두 부위가 3회 안에 끝날 확률은 0.49 + 2 × 0.7 × 0.3 × 0.8 = 0.826이다.
  expect(total.slice(48, 50)).toEqual([2 * 490750, 3 * 490750])
  expect(total.slice(81, 83)).toEqual([3 * 490750, 4 * 490750])
})

it('일반 +6 증폭 실패 후 +5 복구 중의 실패와 +6 재도전 실패를 비용순으로 합친다', () => {
  const result = calculateUpgrade([other(5, 6)], { ...amplify, prices: { contradiction: 50000 } })
  const { total, materials } = estimatePercentiles(result)
  // 첫 성공, 한 번 하락, 복구 중 한 번 더 하락, 두 번 하락의 누적확률은 70, 86.8, 90.16, 94.192%다.
  expect(total.slice(89, 91)).toEqual([558720 + 1067440 + 967440, 558720 + 2 * 1067440])
  expect(materials.contradiction?.slice(89, 91)).toEqual([26, 28])
  // +6 실패 두 번과 +5 실패 세 번을 포함하면 누적확률이 98.9024512%에서 99.0314752%가 된다.
  expect(total[98]).toBe(558720 + 2 * 1067440 + 3 * 967440)
})

it('12부위의 +5 증폭에서 무기 한 번 실패가 방어구 두 번 실패보다 저렴한 경계를 구분한다', () => {
  const slots = [weapon(4, 5), ...Array<Slot>(11).fill(other(4, 5))]
  const result = calculateUpgrade(slots, { ...amplify, prices: { contradiction: 50000 } })
  const { total, materials } = estimatePercentiles(result)
  const minimum = 989200 + 11 * 508720
  // 방어구 한 번 실패까지는 0.8^12 × (1 + 11 × 0.2) ≈ 21.99%, 무기 한 번까지는 약 23.36%다.
  expect(total.slice(20, 24)).toEqual([
    minimum + 967440,
    minimum + 1928400,
    minimum + 1928400,
    minimum + 2 * 967440
  ])
  expect(materials.contradiction?.slice(20, 24)).toEqual([69, 69, 69, 78])
})

it('0원인 시도가 동률이어도 가능한 재료 수량을 골드와 함께 반환한다', () => {
  const result = calculateUpgrade([other(4, 5), weapon(4, 5)], {
    ...safeAmplify,
    amplifyRush: { chancePoints: {}, discountPercent: { safe: { 5: 100 } } }
  })
  const distribution = estimatePercentiles(result)
  expect(distribution.total).toEqual(Array(99).fill(0))
  expect(distribution.gold).toEqual(distribution.total)
  const possible = [1, 2, 3, 4].flatMap((i) => [1, 2, 3, 4].map((j) => 46 * i + 55 * j))
  expect(distribution.materials.harmony).toHaveLength(99)
  for (const quantity of distribution.materials.harmony ?? []) {
    expect(possible).toContain(quantity)
  }
  expect(estimatePercentiles(result)).toEqual(distribution)
})

it('다른 현재 단계와 목표를 가진 12부위의 백분위를 합산하고 재계산해도 결과가 같다', () => {
  const slots = [weapon(4, 5), other(2, 5), ...Array<Slot>(10).fill(other(0, 4))]
  const result = calculateUpgrade(slots, amplify)
  const distribution = estimatePercentiles(result)
  expect(distribution.total).toHaveLength(99)
  const minimumGold = 739200 + 43 * 258720
  const minimumTotal = minimumGold + (5 + 12 + 10 * 10) * 20
  expect(distribution.total[0]).toBe(minimumTotal)
  expect(distribution.gold[0]).toBe(minimumGold)
  expect(distribution.total[63]).toBe(minimumTotal)
  expect(distribution.total[64]).toBe(minimumTotal + 2 * 258720 + 9 * 20)
  expect(distribution.total[70]).toBe(minimumTotal + 2 * 258720 + 9 * 20)
  expect(distribution.total[98]).toBeGreaterThan(distribution.total[70])
  expect(distribution.total).toEqual(distribution.total.toSorted((a, b) => a - b))
  expect(distribution.materials.contradiction).toEqual(
    distribution.total.map((cost, i) => (cost - distribution.gold[i]) / 20)
  )
  expect(estimatePercentiles(result)).toEqual(distribution)
})

it('총비용 백분위마다 그 표본에서 쓴 골드와 두 종류의 재료를 함께 보여 준다', () => {
  const result = calculateUpgrade([weapon(4, 5), other(7, 8)], {
    ...reinforce,
    strategy: 'optimal',
    prices: { ryanCore: 100, clearCube: 100 }
  })
  const distribution = estimatePercentiles(result)
  const { total, gold, materials } = distribution
  expect(total[49]).toBe(1040293)
  expect(total).toEqual(total.toSorted((a, b) => a - b))
  expect(estimatePercentiles(result)).toEqual(distribution)
  const { ryanCore, clearCube } = materials
  if (!ryanCore || !clearCube) {
    throw new Error('강화 재료 누락')
  }
  for (let i = 0; i < 99; i++) {
    expect(total[i]).toBe(gold[i] + 100 * (ryanCore[i] + clearCube[i]))
  }
})

it('일반 무기 +11과 +12만 실패마다 1%p씩 100%까지 누적한다', () => {
  const [eleventh, twelfth] = calculateUpgrade([weapon(10, 12)], reinforce).routes[0]
  expect(eleventh.chances).toEqual(Array.from({ length: 76 }, (_, i) => 25 + i))
  expect(twelfth.chances).toEqual(Array.from({ length: 86 }, (_, i) => 15 + i))
  const armor = calculateUpgrade([other(10, 12)], {
    ...reinforce,
    onBreak: 'protect',
    prices: { clearCube: 0, reinforceProtection: 0 }
  })
  expect(armor.routes[0].map((step) => step.chances)).toEqual([[25], [15]])
})

it('일반 무기 +13부터 파괴 후 +0에서 복구하고 +15까지 부위별 비용을 적용한다', () => {
  const options: Calculation = {
    ...reinforce,
    onBreak: 'protect',
    prices: { clearCube: 0, reinforceProtection: 300 }
  }
  const result = calculateUpgrade([weapon(12, 15), other(12, 15)], options)
  expect(result.routes[0].map((step) => step.chances)).toEqual([[14], [13], [12]])
  expect(result.routes.map((route) => route.map((step) => step.attempt.gold))).toEqual([
    [2836800, 4255200, 6028200],
    [2364000, 3546000, 5023500]
  ])
  for (const route of result.routes) {
    expect(route.map((step) => step.attempt.materials.clearCube)).toEqual([160, 180, 200])
  }
  const before = calculateUpgrade([weapon(0, 12)], options)
  expect(result.routes[0][0].expected.total).toBeCloseTo(
    2836800 / 0.14 + ((300 + before.expected.total) * 0.86) / 0.14
  )
  const weaponOnly = calculateUpgrade([weapon(12, 15)], options)
  expect(weaponOnly.expected.materials.reinforceProtection).toBeCloseTo(
    1 / (0.14 * 0.13 * 0.12) - 1
  )
})

it('12부위 +15 증폭에서 반복 파괴를 포함한 분포가 평균 양쪽에 걸친다', () => {
  const slots = [weapon(0, 15), ...Array<Slot>(11).fill(other(0, 15))]
  const result = calculateUpgrade(slots, amplify)
  expect(result.expected.materials.amplifyProtection).toBeCloseTo(
    12 * (1 / (0.4 * 0.3 * 0.2 ** 3) - 1)
  )
  const distribution = estimatePercentiles(result)
  expect(distribution.total[0]).toBeLessThan(result.expected.total)
  expect(distribution.total[98]).toBeGreaterThan(result.expected.total)
  expect(distribution.total).toEqual(distribution.total.toSorted((a, b) => a - b))
  expect(distribution.materials.amplifyProtection?.[0]).toBeGreaterThan(0)
  const { contradiction, amplifyProtection } = distribution.materials
  if (!contradiction || !amplifyProtection) {
    throw new Error('증폭 재료 누락')
  }
  expect(distribution.total).toEqual(
    distribution.gold.map((gold, i) => gold + 20 * contradiction[i] + 500 * amplifyProtection[i])
  )
  expect(estimatePercentiles(result)).toEqual(distribution)
})
