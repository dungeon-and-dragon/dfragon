import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'

export function gold(value: number | null) {
  if (value === null) {
    return MISSING_VALUE
  }
  const rounded = Math.round(value)

  const sign = rounded < 0 ? '-' : ''

  return sign + goldText(Math.abs(rounded)) + '골드'
}
