import { formatNumber } from '@dfragon/lib/number-format'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import {
  type CharacterDetailView,
  characterImageUrl,
  displayJobName,
  Portrait,
  ServerBadge
} from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'

const STRIP = 'section flex flex-wrap items-center gap-6 px-4 py-6 md:p-3'
const IDENTITY = 'flex min-w-0 grow basis-[240px] flex-col gap-2 max-sm:basis-0'
const STATS = 'flex min-w-0 flex-wrap items-end gap-x-12 gap-y-4 max-sm:basis-full max-sm:gap-x-6'
const LINE = 'flex min-w-0 items-center gap-2 whitespace-nowrap'

export function CharacterPageHeader({
  title,
  detail,
  children
}: {
  title: string
  detail: CharacterDetailView
  children?: ReactNode
}): React.JSX.Element {
  const { character } = detail
  const identity = { serverId: character.serverId, characterId: character.characterId }
  const job = displayJobName(character, detail.card?.role ?? null)

  return (
    <header className={STRIP}>
      <div className="portrait portrait-lg">
        <Portrait src={characterImageUrl(character)} jobName={character.jobName} />
      </div>
      <div className={IDENTITY}>
        <h1 className="screen-title">{title}</h1>
        <div className={LINE}>
          <ServerBadge serverId={character.serverId} />
          <Link
            to="/c/$serverId/$characterId"
            params={identity}
            className="link min-w-0 truncate font-semibold text-fg"
          >
            {character.characterName ?? MISSING_VALUE}
          </Link>
        </div>
        {(job != null || character.level != null) && (
          <div className={LINE}>
            {job != null && <span className="text-fg-muted">{job}</span>}
            {character.level != null && (
              <span className="num text-fg-subtle">{`Lv ${formatNumber(character.level)}`}</span>
            )}
          </div>
        )}
      </div>
      {children != null && <div className={STATS}>{children}</div>}
    </header>
  )
}
