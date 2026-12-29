import { numberFormatter } from '@dfragon/lib/number-format'
const integer = numberFormatter()

const GOLD_UNITS = [
  { size: 100_000_000, name: '억' },
  { size: 10_000, name: '만' },
  { size: 1, name: '' }
] as const

export function goldText(value: number): string {
  if (value === 0) {
    return '0'
  }

  const parts: string[] = []
  let rest = value

  for (const { size, name } of GOLD_UNITS) {
    const count = Math.floor(rest / size)
    rest %= size

    if (count > 0) {
      parts.push(`${integer.format(count)}${name}`)
    }
  }

  return parts.join(' ')
}
