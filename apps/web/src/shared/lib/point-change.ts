import { formatNumber } from '@dfragon/lib/number-format'
export type Trend = 'up' | 'down' | 'flat'

export type PointChange = Readonly<{ points: number; trend: Trend }>

// 보이는 소수 첫째 자리로 먼저 반올림해, 0.0%p로 보이는 차이가 오르거나 내린 것으로 칠해지지 않게 한다.
export function pointChangeOf(points: number): PointChange {
  const rounded = Math.round(points * 10) / 10
  if (rounded > 0) {
    return { points: rounded, trend: 'up' }
  }

  if (rounded < 0) {
    return { points: rounded, trend: 'down' }
  }

  return { points: 0, trend: 'flat' }
}

export function formatPoints(points: number): string {
  return `${formatNumber(Math.abs(points).toFixed(1))}%p`
}
