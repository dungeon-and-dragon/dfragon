import { CODE_COLORS, type CodeSide } from './code-sides'

export function CodeMarker({ side }: { side: CodeSide }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-3 shrink-0 rounded-portrait bg-current outline-1 outline-canvas ${CODE_COLORS[side]}`}
    />
  )
}
