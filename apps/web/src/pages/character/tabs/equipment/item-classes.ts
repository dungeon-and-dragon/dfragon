export const itemClasses = {
  iconSpace: 'size-game-icon shrink-0',
  item: 'flex min-w-0 items-center gap-3',
  itemText: 'flex min-w-0 flex-wrap items-center gap-2',
  stripGroup:
    'grid grid-cols-[max-content_minmax(0,max-content)_max-content_1fr] items-center justify-items-start gap-x-2 gap-y-1 max-sm:gap-x-1 max-sm:[&_*]:text-xs max-sm:[&_*]:font-normal @min-[1100px]:w-[40%] @min-[1100px]:shrink-0',
  stripRow: 'col-span-full grid grid-cols-subgrid items-center justify-items-start',
  stripMuted: 'text-fg-muted',
  stripNumber: 'num text-fg-muted',
  stripBonus: 'text-xs text-fg-subtle',
  spacer: 'grow'
} as const

export const itemTableClasses = {
  root: 'text-sm',
  slot: 'text-xs whitespace-nowrap text-fg-subtle',
  muted: 'text-fg-muted',
  missing: 'text-fg-subtle',
  heading: 'section-title',
  count: 'section-title-count'
} as const
