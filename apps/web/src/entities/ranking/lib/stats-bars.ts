import { numberFormatter } from '@dfragon/lib/number-format'
const AWAKENING_MARK = '眞'

const percent = numberFormatter({
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

export function shareText(count: number, total: number): string {
  if (total <= 0) {
    return percent.format(0)
  }

  return percent.format(count / total)
}

export function isAwakenedJob({ jobGrowName }: Readonly<{ jobGrowName: string | null }>): boolean {
  return jobGrowName !== null && jobGrowName.startsWith(AWAKENING_MARK)
}
