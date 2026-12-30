import type { Budget, calculateUpgrade, Passage } from './calculate'
import type { Material } from './rules'

type Result = ReturnType<typeof calculateUpgrade>

// 같은 입력은 같은 백분위로 보이게 하고, 각 1% 구간에 표본 100개를 배정한다.
const SIZE = 10000

function sampler() {
  let seed = 1
  function draw(bound: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0

    return Math.floor((seed / 4294967296) * bound)
  }

  return draw
}

function attemptCounts(chances: number[]) {
  const counts = new Uint32Array(SIZE)
  let remaining = 1
  let start = 0
  for (let i = 0; start < SIZE; i++) {
    const chance = chances[Math.min(i, chances.length - 1)]
    remaining *= 1 - chance / 100
    const end = Math.round((1 - remaining) * SIZE)
    counts.fill(i + 1, start, end)
    start = end
  }

  return counts
}

type Vector = (budget: Budget) => number[]
type Distribution = Map<number, { cost: number[]; probability: number }>

// 복구와 여러 부위를 합칠 때 서로 다른 금액 수와 조합 수가 급증하면 표본 계산으로 전환한다.
const MAX_COSTS = 1024
const MAX_PAIRS = 50000

function addMass(
  distribution: Distribution,
  cost: number[],
  probability: number,
  extra?: number[]
) {
  const total = cost[0] + (extra?.[0] ?? 0)
  // 동률은 확률만 합치고 실제로 함께 쓴 골드와 재료 한 세트를 유지한다.
  const previous = distribution.get(total)
  if (previous) {
    previous.probability += probability
  } else {
    distribution.set(total, {
      cost: extra ? cost.map((value, i) => value + extra[i]) : cost,
      probability
    })
  }
}

function costDistribution(steps: Passage[], vector: Vector, limit: number) {
  const cache = new Map<Passage, Distribution>()
  let pairs = 0
  function convolve(left: Distribution, right: Distribution, reserved = 0) {
    pairs += left.size * right.size
    if (pairs > MAX_PAIRS) {
      return null
    }
    const sums: Distribution = new Map()
    for (const a of left.values()) {
      for (const b of right.values()) {
        // 비용은 음수가 없으므로 한도를 넘은 조합은 이후에도 한도 안에 들어오지 않는다.
        if (a.cost[0] + b.cost[0] + reserved > limit) {
          continue
        }
        addMass(sums, a.cost, a.probability * b.probability, b.cost)
        if (sums.size > MAX_COSTS) {
          return null
        }
      }
    }

    return sums
  }

  function combine(route: Passage[], initial: number[]): Distribution | null {
    let sums: Distribution = new Map()
    addMass(sums, initial, 1)
    let reserved = route.reduce((sum, step) => sum + step.attempt.total, 0)
    for (const step of route) {
      const costs = cache.get(step) ?? passageCosts(step)
      if (!costs) {
        return null
      }
      cache.set(step, costs)
      reserved -= step.attempt.total
      const next = convolve(sums, costs, reserved)
      if (!next) {
        return null
      }
      sums = next
    }

    return sums
  }

  function passageCosts(step: Passage): Distribution | null {
    const attempt = vector(step.attempt)
    let pending: Distribution = new Map()
    addMass(pending, attempt, 1)
    if (step.chances[0] === 100) {
      return pending
    }
    const failure = vector(step.failure)
    const retry = combine(
      step.recovery,
      attempt.map((value, i) => value + failure[i])
    )
    if (!retry) {
      return null
    }
    const costs: Distribution = new Map()
    let remaining = 1
    for (let i = 0; pending.size; i++) {
      const chance = step.chances[Math.min(i, step.chances.length - 1)] / 100
      for (const { cost, probability } of pending.values()) {
        addMass(costs, cost, probability * remaining * chance)
        if (costs.size > MAX_COSTS) {
          return null
        }
      }
      remaining *= 1 - chance
      if (remaining <= Number.EPSILON) {
        break
      }
      const next = convolve(pending, retry)
      if (!next) {
        return null
      }
      pending = next
    }

    return costs
  }

  return combine(steps, vector({ total: 0, gold: 0, materials: {} }))
}

const COST_LIMIT_FACTOR = 1.5
const CDF_TOLERANCE = 1e-14

function percentiles(steps: Passage[], vector: Vector, mean: number) {
  // 여러 부위의 합은 평균 근처부터 계산하고, 99%가 부족하면 마르코프 부등식의 상한까지 넓힌다.
  for (let multiple = COST_LIMIT_FACTOR; ; multiple *= COST_LIMIT_FACTOR) {
    const costs = costDistribution(steps, vector, multiple * mean)
    if (!costs) {
      return null
    }
    const selected: number[][] = []
    let cumulative = 0
    for (const { cost, probability } of [...costs.values()].sort((a, b) => a.cost[0] - b.cost[0])) {
      cumulative += probability
      // 잘라낸 꼬리를 재분배하지 않고 정수 백분위 경계의 부동소수점 오차만 허용한다.
      while (selected.length < 99 && (selected.length + 1) / 100 <= cumulative + CDF_TOLERANCE) {
        selected.push(cost)
      }
    }
    if (selected.length === 99) {
      return selected
    }

    if (multiple >= 100) {
      return null
    }
  }
}

function samplePercentiles(steps: Passage[], vector: Vector, width: number) {
  const draw = sampler()
  const cache = new Map<Passage, Float64Array>()
  function combine(steps: Passage[]) {
    const sums = new Float64Array(SIZE * width)
    const order = new Uint32Array(SIZE)
    for (let i = 0; i < SIZE; i++) {
      order[i] = i
    }
    for (const step of steps) {
      const samples = sample(step)
      if (step.chances[0] === 100) {
        for (let i = 0; i < sums.length; i++) {
          sums[i] += samples[i]
        }
        continue
      }
      // 각 부위와 복구 단계의 비용을 독립적으로 합산하되 같은 시도의 골드와 재료는 함께 옮긴다.
      for (let i = SIZE - 1; i >= 0; i--) {
        const j = draw(i + 1)
        const picked = order[j]
        const source = picked * width
        order[j] = order[i]
        order[i] = picked
        for (let k = 0; k < width; k++) {
          sums[i * width + k] += samples[source + k]
        }
      }
    }

    return sums
  }

  function sample(step: Passage): Float64Array {
    const previous = cache.get(step)
    if (previous) {
      return previous
    }
    const counts = attemptCounts(step.chances)
    const attempt = vector(step.attempt)
    const failure = vector(step.failure)
    const recovery = step.recovery.length ? combine(step.recovery) : null
    const samples = new Float64Array(SIZE * width)
    for (let i = 0; i < SIZE; i++) {
      const tries = counts[i]
      const offset = i * width
      for (let k = 0; k < width; k++) {
        samples[offset + k] = attempt[k] * tries + failure[k] * (tries - 1)
      }
      if (recovery) {
        for (let n = 1; n < tries; n++) {
          const source = draw(SIZE) * width
          for (let k = 0; k < width; k++) {
            samples[offset + k] += recovery[source + k]
          }
        }
      }
    }
    cache.set(step, samples)

    return samples
  }

  const sums = combine(steps)
  const offsets = Array.from({ length: SIZE }, (_, i) => i * width)
  offsets.sort((a, b) => sums[a] - sums[b])

  return Array.from({ length: 99 }, (_, i) => {
    const offset = offsets[((i + 1) * SIZE) / 100 - 1]

    return sums.subarray(offset, offset + width)
  })
}

export function estimatePercentiles({ routes, expected }: Result) {
  const materials = Object.keys(expected.materials) as Material[]
  function vector(budget: Budget) {
    return [budget.total, budget.gold, ...materials.map((key) => budget.materials[key] ?? 0)]
  }

  const steps = routes.flat()
  const selected =
    percentiles(steps, vector, expected.total) ??
    samplePercentiles(steps, vector, materials.length + 2)
  function column(index: number) {
    return selected.map((cost) => cost[index])
  }
  const quantities: Partial<Record<Material, number[]>> = {}
  for (const [index, key] of materials.entries()) {
    quantities[key] = column(index + 2)
  }

  return { total: column(0), gold: column(1), materials: quantities }
}
