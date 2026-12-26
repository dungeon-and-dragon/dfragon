export function LoadingLine({ short = false }: { short?: boolean }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`loading-line loading-line-animated${short ? ' loading-line-sm' : ''}`}
    >
      <span />
    </span>
  )
}
