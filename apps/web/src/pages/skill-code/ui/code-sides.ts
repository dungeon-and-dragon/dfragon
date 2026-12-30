export type CodeSide = keyof typeof CODE_NAMES
export type ViewMode = CodeSide | 'compare'

export const CODE_NAMES = {
  a: '첫 번째 코드(빨강)',
  b: '두 번째 코드(파랑)'
} as const

export const CODE_COLORS = {
  a: 'text-fg-danger',
  b: 'text-signal'
} as const satisfies Record<CodeSide, string>

export const COMPARISON_NAME = `${CODE_NAMES.a}, ${CODE_NAMES.b} 비교`
