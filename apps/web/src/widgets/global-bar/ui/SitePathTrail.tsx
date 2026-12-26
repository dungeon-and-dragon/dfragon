import { ChevronRightIcon } from '@dfragon/ui'
import { Fragment } from 'react'

export function SitePathTrail({ segments }: { segments: readonly string[] }): React.JSX.Element {
  const current = segments.at(-1)

  return (
    <span className="flex min-w-0 items-center gap-1 text-xs">
      {segments.slice(0, -1).map((label, index) => (
        <Fragment key={`${index}/${label}`}>
          <span className="text-fg-muted">{label}</span>
          <ChevronRightIcon aria-hidden="true" className="size-3 text-fg-subtle" />
        </Fragment>
      ))}
      {current !== undefined && <span className="truncate font-semibold text-fg">{current}</span>}
    </span>
  )
}
