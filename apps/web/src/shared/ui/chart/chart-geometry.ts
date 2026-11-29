export type Scale = Readonly<{ min: number; max: number; ticks: readonly number[] }>

export type Point = Readonly<{ index: number; value: number }>

const NICE_STEPS = [1, 2, 2.5, 5, 10]
const SPLIT_LABEL_MIN_SHARE = 0.12

function niceStep(span: number, count: number): number {
  const raw = span / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = NICE_STEPS.find((candidate) => candidate * power >= raw) ?? 10

  return step * power
}

function roundTick(value: number): number {
  return Number(value.toPrecision(12))
}

export function niceScale(min: number, max: number, count: number): Scale {
  const low = Math.min(min, max)
  const high = Math.max(min, max)
  const span = high > low ? high - low : Math.max(Math.abs(high), 1)
  const step = niceStep(span, count)
  const start = Math.floor(low / step) * step
  const end = Math.max(Math.ceil(high / step) * step, start + step)
  const tickCount = Math.round((end - start) / step)
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => roundTick(start + index * step))

  const first = ticks[0] ?? start
  const last = ticks.at(-1) ?? end

  return { min: first, max: last, ticks }
}

export function positionOf(value: number, scale: Scale, from: number, to: number): number {
  return from + ((value - scale.min) / (scale.max - scale.min)) * (to - from)
}

export function definedRuns(values: readonly (number | null)[]): Point[][] {
  const runs: Point[][] = []
  let run: Point[] = []
  for (const [index, value] of values.entries()) {
    if (value == null) {
      if (run.length > 0) {
        runs.push(run)
      }

      run = []
    } else {
      run.push({ index, value })
    }
  }

  if (run.length > 0) {
    runs.push(run)
  }

  return runs
}

export function valuedSpan(valued: readonly boolean[]): Readonly<{ start: number; end: number }> {
  const start = valued.indexOf(true)

  if (start < 0) {
    return { start: 0, end: valued.length }
  }

  const end = valued.lastIndexOf(true) + 1

  return { start, end }
}

export type AxisMap = Readonly<{ slope: number; offset: number }>

export function axisRewind(
  previous: AxisMap,
  current: AxisMap
): Readonly<{ scale: number; shift: number }> {
  if (previous.slope === 0 || current.slope === 0) {
    return { scale: 1, shift: 0 }
  }

  const scale = previous.slope / current.slope
  const shift = previous.offset - scale * current.offset

  return { scale, shift }
}

export function lastDefined(values: readonly (number | null)[]): Point | undefined {
  return definedRuns(values).at(-1)?.at(-1)
}

export type StackPiece = Readonly<{ from: number; to: number; top: boolean }>

export function stackPieces(values: readonly number[]): StackPiece[] {
  const topIndex = values.findLastIndex((value) => value > 0)
  let from = 0

  return values.map((value, index) => {
    const to = from + Math.max(value, 0)
    const top = index === topIndex
    const piece = { from, to, top }
    from = to

    return piece
  })
}

export function splitLabelShown(value: number, total: number): boolean {
  return total > 0 && value / total >= SPLIT_LABEL_MIN_SHARE
}

function svgNumber(value: number): string {
  return value.toFixed(1)
}

export function topRoundedBarPath({
  x,
  width,
  top,
  bottom,
  radius
}: {
  x: number
  width: number
  top: number
  bottom: number
  radius: number
}): string {
  const r = Math.max(0, Math.min(radius, width / 2, bottom - top))
  const right = x + width

  return [
    `M${svgNumber(x)} ${svgNumber(bottom)}`,
    `V${svgNumber(top + r)}`,
    `Q${svgNumber(x)} ${svgNumber(top)} ${svgNumber(x + r)} ${svgNumber(top)}`,
    `H${svgNumber(right - r)}`,
    `Q${svgNumber(right)} ${svgNumber(top)} ${svgNumber(right)} ${svgNumber(top + r)}`,
    `V${svgNumber(bottom)}`,
    'Z'
  ].join(' ')
}

type PathPoint = Readonly<{ x: number; y: number }>

// 점 사이 곡선이 양 끝 값을 넘으면 없는 값이 그려지므로 기울기를 양옆 구간 기울기 안으로 누른다(Steffen 1990).
function curveSlopes(points: readonly PathPoint[]): number[] {
  const spans = points.slice(1).map((to, index) => {
    const from = points[index] ?? to
    const run = to.x - from.x

    return { run, slope: (to.y - from.y) / run }
  })

  return points.map((_, index) => {
    const before = spans[index - 1]
    const after = spans[index]

    if (before === undefined || after === undefined) {
      const only = before ?? after

      if (only === undefined) {
        return 0
      }

      return only.slope
    }

    const mean = (before.slope * after.run + after.slope * before.run) / (before.run + after.run)

    return (
      (Math.sign(before.slope) + Math.sign(after.slope)) *
      Math.min(Math.abs(before.slope), Math.abs(after.slope), Math.abs(mean) / 2)
    )
  })
}

export function curvePath(points: readonly PathPoint[]): string {
  const [first, ...rest] = points
  if (first == null) {
    return ''
  }

  const start = `M${svgNumber(first.x)} ${svgNumber(first.y)}`
  if (rest.length === 0) {
    return `${start} h0`
  }

  const slopes = curveSlopes(points)
  const curves = rest.map((to, index) => {
    const from = points[index] ?? to
    const third = (to.x - from.x) / 3
    const leave = from.y + (slopes[index] ?? 0) * third
    const arrive = to.y - (slopes[index + 1] ?? 0) * third

    return `C${svgNumber(from.x + third)} ${svgNumber(leave)} ${svgNumber(to.x - third)} ${svgNumber(arrive)} ${svgNumber(to.x)} ${svgNumber(to.y)}`
  })

  return [start, ...curves].join(' ')
}

export function alignedScale(max: number, intervals: number): Scale {
  const count = Math.max(intervals, 1)
  const step = niceStep(max > 0 ? max : 1, count)
  const ticks = Array.from({ length: count + 1 }, (_, index) => roundTick(index * step))
  const top = roundTick(count * step)

  return { min: 0, max: top, ticks }
}

export type BoxStats = Readonly<{
  p5: number
  p25: number
  median: number
  p75: number
  p95: number
  max: number
}>

const BOX_PLOT_TICK_COUNT = 4

export function boxPlotScale(
  stats: readonly BoxStats[],
  tickCount = BOX_PLOT_TICK_COUNT
): Scale | undefined {
  if (stats.length === 0) {
    return undefined
  }

  const low = Math.min(...stats.map(({ p5 }) => p5))
  const high = Math.max(...stats.map(({ max }) => max))

  return niceScale(low, high, tickCount)
}
