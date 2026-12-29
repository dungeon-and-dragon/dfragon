import { formatNumber } from '@dfragon/lib/number-format'
export function BoardTitle({
  label,
  filled,
  total,
  round
}: {
  label: string
  filled: number
  total: number
  round: number | null
}): React.JSX.Element {
  return (
    <>
      <h1 className="m-0 shrink-0 text-base font-semibold tracking-heading text-fg">{label}</h1>
      <span className="shrink-0 num text-base font-semibold text-fg">
        {formatNumber(filled)}
        <span className="text-fg-subtle">/{formatNumber(total)}</span>
      </span>
      {round !== null && (
        <span
          aria-label={`${formatNumber(round)}번째 ${label}`}
          role="img"
          className="shrink-0 num text-base font-semibold text-fg"
        >
          #{formatNumber(round)}
        </span>
      )}
    </>
  )
}
