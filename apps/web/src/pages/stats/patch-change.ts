import { formatPoints, type PointChange, type Trend } from '#shared/lib/point-change'

export const TREND_TEXT: Readonly<Record<Trend, string>> = {
  up: 'text-chart-1',
  down: 'text-chart-8',
  flat: 'text-fg-muted'
}

export const TREND_BAR: Readonly<Record<Trend, string>> = {
  up: 'bg-chart-1',
  down: 'bg-chart-8',
  flat: 'bg-chart-base'
}

const TREND_SIGN: Readonly<Record<Trend, string>> = { up: '+', down: '-', flat: '' }

export function formatChange({ trend, points }: PointChange): string {
  return `${TREND_SIGN[trend]}${formatPoints(points)}`
}
