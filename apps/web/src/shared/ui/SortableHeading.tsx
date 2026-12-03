import { ChevronDownIcon, ChevronUpIcon } from '@dfragon/ui'

export type SortDirection = 'ascending' | 'descending'

const SORT_BUTTON = 'inline-flex cursor-pointer items-center gap-1 hover:text-fg'

export function SortableHeading({
  label,
  direction,
  sorted,
  onSort,
  className = ''
}: {
  label: string
  direction: SortDirection
  sorted: boolean
  onSort?: (() => void) | undefined
  className?: string
}): React.JSX.Element {
  const heading = <HeadingLabel label={label} direction={direction} sorted={sorted} />

  return (
    <th scope="col" aria-sort={sorted ? direction : undefined} className={className}>
      {onSort !== undefined ? (
        <button type="button" className={SORT_BUTTON} onClick={onSort}>
          {heading}
        </button>
      ) : (
        heading
      )}
    </th>
  )
}

function HeadingLabel({
  label,
  direction,
  sorted
}: {
  label: string
  direction: SortDirection
  sorted: boolean
}): React.JSX.Element {
  if (!sorted) {
    return <>{label}</>
  }

  const Icon = direction === 'ascending' ? ChevronUpIcon : ChevronDownIcon

  return (
    <span className="inline-flex items-center gap-1 text-fg">
      {label}
      <Icon className="size-icon-sm" />
    </span>
  )
}
