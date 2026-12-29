import { formatNumber } from '@dfragon/lib/number-format'
import { ChevronDownIcon, ChevronUpIcon } from '@dfragon/ui'

export type SortDirection = 'ascending' | 'descending'

const SORT_BUTTON = 'inline-flex cursor-pointer items-center gap-1 hover:text-fg'

function ariaSortOf(
  direction: SortDirection,
  sorted: boolean,
  priority: number | null | undefined
): SortDirection | undefined {
  if (!sorted) {
    return undefined
  }

  if (priority === undefined || priority === 0) {
    return direction
  }

  return undefined
}

function buttonLabelOf(
  label: string,
  direction: SortDirection,
  sorted: boolean,
  priority: number | null | undefined
): string | undefined {
  if (priority === undefined) {
    return undefined
  }

  if (!sorted || priority === null) {
    return `${label} 정렬`
  }

  const directionLabel = direction === 'ascending' ? '오름차순' : '내림차순'

  return `${label} 정렬, ${formatNumber(priority + 1)}순위 ${directionLabel}`
}

export function SortableHeading({
  label,
  direction,
  sorted,
  priority,
  onSort,
  className = ''
}: {
  label: string
  direction: SortDirection
  sorted: boolean
  priority?: number | null
  onSort?: (() => void) | undefined
  className?: string
}): React.JSX.Element {
  const ariaSort = ariaSortOf(direction, sorted, priority)
  const buttonLabel = buttonLabelOf(label, direction, sorted, priority)
  const heading = (
    <HeadingLabel label={label} direction={direction} sorted={sorted} priority={priority} />
  )

  return (
    <th scope="col" aria-sort={ariaSort} className={className}>
      {onSort !== undefined ? (
        <button type="button" className={SORT_BUTTON} aria-label={buttonLabel} onClick={onSort}>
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
  sorted,
  priority
}: {
  label: string
  direction: SortDirection
  sorted: boolean
  priority: number | null | undefined
}): React.JSX.Element {
  if (!sorted) {
    return <>{label}</>
  }

  const Icon = direction === 'ascending' ? ChevronUpIcon : ChevronDownIcon
  const isMulti = priority !== undefined && priority !== null
  const labelClass = isMulti
    ? 'inline-flex items-center gap-1 text-signal'
    : 'inline-flex items-center gap-1 text-fg'

  return (
    <span className={labelClass}>
      {label}
      <Icon className="size-icon-sm" />
      {isMulti && <span className="num">{formatNumber(priority + 1)}</span>}
    </span>
  )
}
