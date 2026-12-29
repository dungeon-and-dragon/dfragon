const DECIMAL_TEXT = /^([+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+))(%p?)?$/
const DIGIT_GROUP = /\d{3}/g
const DEFAULT_FORMATTER = numberFormatter({ maximumSignificantDigits: 21 })

export function numberFormatter(options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  return new Intl.NumberFormat('ko-KR', { ...options, useGrouping: true })
}

export function formatNumber(
  value: number | bigint | string,
  options?: Intl.NumberFormatOptions
): string {
  if (typeof value === 'string') {
    const match = DECIMAL_TEXT.exec(value)
    if (match?.[0] !== value) {
      return value
    }

    const [, digits, suffix = ''] = match
    const decimal = digits.replaceAll(',', '')
    if (options === undefined) {
      return groupDecimal(decimal) + suffix
    }

    const formatter = numberFormatter(suffix ? { ...options, style: 'decimal' } : options)

    return formatter.format(decimal as `${number}`) + suffix
  }

  if (options !== undefined) {
    return numberFormatter(options).format(value)
  }

  if (typeof value === 'bigint') {
    return groupDecimal(String(value))
  }

  return DEFAULT_FORMATTER.format(value)
}

function groupDecimal(value: string): string {
  const [integer, fraction] = value.split('.')
  const signLength = integer.startsWith('+') || integer.startsWith('-') ? 1 : 0
  const firstGroupLength = (integer.length - signLength) % 3 || 3
  const groupStart = signLength + firstGroupLength
  const grouped =
    integer.slice(0, groupStart) + integer.slice(groupStart).replace(DIGIT_GROUP, ',$&')

  if (fraction !== undefined) {
    return `${grouped}.${fraction}`
  }

  return grouped
}
