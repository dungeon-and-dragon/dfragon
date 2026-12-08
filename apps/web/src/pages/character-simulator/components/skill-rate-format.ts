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
