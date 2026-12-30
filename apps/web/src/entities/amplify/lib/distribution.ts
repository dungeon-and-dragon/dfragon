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

export function estimatePercentiles({ routes, expected }: Result) {
  const draw = sampler()
  const materials = Object.keys(expected.materials) as Material[]
  const width = materials.length + 2
  const cache = new Map<Passage, Float64Array>()
  function vector(budget: Budget) {
    return [budget.total, budget.gold, ...materials.map((key) => budget.materials[key] ?? 0)]
  }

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

  const sums = combine(routes.flat())
  const offsets = Array.from({ length: SIZE }, (_, i) => i * width)
  offsets.sort((a, b) => sums[a] - sums[b])
  const selected = Array.from({ length: 99 }, (_, i) => offsets[((i + 1) * SIZE) / 100 - 1])
  function column(index: number) {
    return selected.map((offset) => sums[offset + index])
  }
  const quantities: Partial<Record<Material, number[]>> = {}
  for (const [index, key] of materials.entries()) {
    quantities[key] = column(index + 2)
  }

  return { total: column(0), gold: column(1), materials: quantities }
}
