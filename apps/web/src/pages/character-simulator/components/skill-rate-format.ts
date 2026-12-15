export const integer = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })

export const oneDecimal = new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

export const threeDecimals = new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3
})

export const multiplier = new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3
})

export const signedPercent = new Intl.NumberFormat('ko-KR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})

export function changeTone(change: number): string {
  if (change > 0) {
    return 'text-fg-success'
  }

  if (change < 0) {
    return 'text-fg-danger'
  }

  return 'text-fg-muted'
}

export const seconds = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 })

const percent = new Intl.NumberFormat('ko-KR', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})
const hpPercent = new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: 3 })
const compact = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumSignificantDigits: 5 })

export function changeText(change: number | null): string {
  if (change === null) {
    return ''
  }

  const text = percent.format(change)

  if (text === percent.format(0)) {
    return ''
  }

  return text
}

export function hpShareText(damage: number, maxHp: number): string {
  const share = damage / maxHp

  if (share > 0 && share < 0.00001) {
    return '<0.001%'
  }

  return hpPercent.format(share)
}

export function damageText(value: number): string {
  if (value > 0 && value < 1) {
    return '<1'
  }

  return compact.format(value)
}
