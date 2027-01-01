import { PROFESSION_KINDS, type ProfessionKind } from '@dfragon/lib/professions'
import { ChevronRightIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { PROFESSION_PATHS, PROFESSIONS_HOME } from './professionLocation'
import { PROFESSIONS } from './recipeNavigation'

export const PROFESSIONS_TITLE = '전문직업 계산기'

export function ProfessionFlask({ compact = false }: { compact?: boolean }) {
  const frame = compact ? 'size-icon-lg' : 'size-12'
  const icon = compact ? 'size-[2.5rem]' : 'size-[3.75rem]'

  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${frame}`}>
      <img src="/icons/professions/flask.png" alt="" className={`${icon} max-w-none shrink-0`} />
    </span>
  )
}

export function ProfessionEmblem({
  kind,
  large = false
}: {
  kind: ProfessionKind
  large?: boolean
}) {
  const frame = large ? 'size-12 rounded-control bg-inset' : 'size-icon-lg'
  const icon = large ? 'size-game-icon rounded-icon' : 'size-icon-md rounded-badge'

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${frame}`}>
      <img src={`/icons/professions/${kind}.png`} alt="" className={icon} />
    </span>
  )
}

export function ProfessionToolbar({ profession }: { profession: ProfessionKind }) {
  return (
    <nav
      aria-label="전문직업"
      className="box-border flex min-h-[calc(var(--height-row)+1px)] flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-line px-4 py-2 md:px-3 md:py-1"
    >
      <Link
        to={PROFESSIONS_HOME}
        search={{}}
        activeOptions={{ exact: true, includeSearch: false }}
        className="focus-ring-inset flex items-center gap-2 rounded-control text-sm text-fg-muted no-underline transition-colors hover:text-fg"
      >
        <ProfessionFlask compact />
        {PROFESSIONS_TITLE}
        <ChevronRightIcon className="size-icon-sm" />
      </Link>
      <div className="flex flex-wrap gap-1">
        {PROFESSION_KINDS.map((kind) => (
          <Link
            key={kind}
            to={PROFESSION_PATHS[kind]}
            search={{}}
            activeOptions={{ exact: true, includeSearch: false }}
            className="focus-ring-inset flex items-center gap-1 rounded-control px-2 py-2 text-sm font-medium text-fg no-underline transition-colors hover:bg-surface data-[status=active]:bg-inset data-[status=active]:font-semibold data-[status=active]:text-signal md:gap-2 md:px-3"
            aria-current={profession === kind ? 'page' : undefined}
          >
            <ProfessionEmblem kind={kind} />
            {PROFESSIONS[kind]}
          </Link>
        ))}
      </div>
    </nav>
  )
}
