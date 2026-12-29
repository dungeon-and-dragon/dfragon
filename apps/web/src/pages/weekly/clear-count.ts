import { formatNumber } from '@dfragon/lib/number-format'
type ClearCount = Readonly<{ count: number; hard?: number; normal?: number }>

export function formatClearCount({ count, hard = 0, normal = 0 }: ClearCount): string {
  if (hard > 0 && normal > 0) {
    return `하드 ${formatNumber(hard)}회 | 노말 ${formatNumber(normal)}회`
  }

  return `${formatNumber(count)}회`
}
