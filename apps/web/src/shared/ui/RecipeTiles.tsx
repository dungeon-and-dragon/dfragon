import { formatNumber } from '@dfragon/lib/number-format'
import { ChevronDownIcon, ChevronUpIcon, Tooltip } from '@dfragon/ui'
import { type ComponentProps, type ReactElement, type ReactNode, useId } from 'react'

export type RecipeTooltip = {
  handle: ReturnType<typeof Tooltip.createHandle<string>>
  id: string
  activeTriggerId: string | undefined
}

export function RecipeGroupHeading({
  name,
  count,
  expanded,
  onToggle
}: {
  name: string
  count: number
  expanded: boolean
  onToggle: () => void
}) {
  const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon

  return (
    <h2 className="m-0">
      <button
        type="button"
        aria-expanded={expanded}
        className="focus-ring-inset flex h-control-sm w-full cursor-pointer items-center gap-2 rounded-control border-0 bg-surface px-2 text-left font-sans text-sm font-semibold tabular-nums text-fg hover:bg-control-hover"
        onClick={onToggle}
      >
        <span>{name}</span>
        <span className="text-xs font-normal text-fg-muted">{formatNumber(count)}개</span>
        <Chevron className="ml-auto size-icon-sm" />
      </button>
    </h2>
  )
}

export function RecipeTiles({
  label,
  children,
  showNames = false
}: {
  label: string
  children: ReactNode
  showNames?: boolean
}) {
  const columns = showNames
    ? 'grid-cols-[repeat(auto-fill,minmax(6rem,1fr))]'
    : 'grid-cols-[repeat(auto-fill,minmax(56px,1fr))]'

  return (
    <ul role="list" aria-label={label} className={`m-0 grid list-none gap-2 px-1 py-2 ${columns}`}>
      {children}
    </ul>
  )
}

export function RecipeTile({
  tooltip,
  recipeKey,
  className = '',
  ...props
}: ComponentProps<'button'> & {
  tooltip: RecipeTooltip | undefined
  recipeKey: string
}) {
  return (
    <RecipeTooltipTrigger tooltip={tooltip} recipeKey={recipeKey}>
      <button
        {...props}
        type="button"
        className={`focus-ring-inset relative flex h-16 w-full cursor-pointer items-center justify-center rounded-control border border-line bg-canvas p-0 pt-1 hover:bg-control-hover aria-pressed:border-signal aria-pressed:bg-inset aria-pressed:shadow-selected ${className}`}
      />
    </RecipeTooltipTrigger>
  )
}

export function RecipeTooltipTrigger({
  tooltip,
  recipeKey,
  children
}: {
  tooltip: RecipeTooltip | undefined
  recipeKey: string
  children: ReactElement
}) {
  const triggerId = useId()

  if (tooltip === undefined) {
    return children
  }

  return (
    <Tooltip.Trigger
      id={triggerId}
      handle={tooltip.handle}
      payload={recipeKey}
      delay={0}
      render={children}
      aria-describedby={tooltip.activeTriggerId === triggerId ? tooltip.id : undefined}
    />
  )
}
