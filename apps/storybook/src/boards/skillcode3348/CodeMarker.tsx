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

export function CodeMarker({ side }: { side: CodeSide }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-3 shrink-0 rounded-portrait bg-current outline-1 outline-canvas ${CODE_COLORS[side]}`}
    />
  )
}
