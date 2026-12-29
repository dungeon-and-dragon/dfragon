import { formatNumber } from '@dfragon/lib/number-format'
import {
  CHARACTER_PAGE_PATHS,
  type CharacterPage,
  characterImageUrl,
  displayJobName,
  isMaxLevel,
  Portrait,
  ServerBadge
} from '#entities/character'
import { Link } from '@tanstack/react-router'
import { AdventureLink } from './AdventureLink'
import type { ReactNode } from 'react'
import type { StoredCharacter } from '#entities/ranking'
import { PortraitPreview } from '#shared/ui/PortraitPreview'

export type CharacterCellCharacter = Pick<
  StoredCharacter,
  'serverId' | 'characterId' | 'characterName' | 'level' | 'jobName' | 'jobGrowName' | 'role'
>

export function CharacterCell({
  character,
  adventureName = null,
  afterJob,
  narrowStats,
  narrowStatsClassName = 'sm:hidden',
  portrait,
  stackOnCompact,
  stackJob = false,
  characterPage = 'detail',
  linkName = true,
  hideServer = false,
  compactDetails
}: {
  character: CharacterCellCharacter
  adventureName?: string | null
  afterJob?: ReactNode
  narrowStats?: ReactNode
  narrowStatsClassName?: string
  portrait?: ReactNode
  stackOnCompact?: boolean
  stackJob?: boolean
  characterPage?: CharacterPage
  linkName?: boolean
  hideServer?: boolean
  compactDetails?: ReactNode
}): React.JSX.Element {
  const job = displayJobName(character, character.role)
  const { level } = character
  const showsLevel = level != null && !isMaxLevel(level)
  const image = characterImageUrl(character)
  const hasCompactDetails = compactDetails != null
  const compactPortrait = hasCompactDetails ? 'max-[360px]:hidden' : ''
  const compactGap = hasCompactDetails ? 'max-sm:gap-1' : ''
  const compactDetailVisibility = hasCompactDetails ? 'max-sm:hidden' : ''
  const portraitFrame = (
    <span className={`portrait portrait-sm ${compactPortrait}`}>
      {portrait ?? <Portrait src={image} jobName={character.jobName} />}
    </span>
  )
  const portraitGap = stackOnCompact ? 'max-md:gap-2' : ''
  const stack = stackOnCompact ? 'max-md:flex-wrap max-md:gap-y-0' : ''
  const desktopStack = stackJob ? 'md:grid md:grid-cols-[max-content_minmax(0,1fr)] md:gap-y-0' : ''
  const lineBreak = stackOnCompact ? 'max-md:block max-md:basis-full' : ''
  const narrowDetails = stackOnCompact ? 'max-md:max-w-full max-md:flex-wrap max-md:gap-y-0' : ''
  const desktopDetails = stackJob ? 'md:contents' : ''
  const nameSize = stackOnCompact ? 'max-md:max-w-full max-md:shrink-0' : ''
  const jobGroupPlacement = stackJob ? 'md:col-span-full' : ''
  const jobWrap = stackJob ? 'md:whitespace-normal md:wrap-anywhere' : ''
  const stackedCell = stackJob ? 'md:min-w-max md:gap-2' : ''

  const nameClass = `min-w-0 truncate text-sm font-semibold text-fg ${nameSize}`

  return (
    <div className={`flex min-w-0 items-center gap-3 ${compactGap} ${portraitGap} ${stackedCell}`}>
      {portrait == null ? (
        <PortraitPreview src={image}>{portraitFrame}</PortraitPreview>
      ) : (
        portraitFrame
      )}
      <span className="flex min-w-0 flex-col">
        {/* 칸이 좁으면 서버를 윗줄에 두고 이름과 직업을 아랫줄로 내린다. */}
        <span className={`flex min-w-0 items-center gap-2 ${stack} ${desktopStack}`}>
          {!hideServer && (
            <>
              <ServerBadge serverId={character.serverId} />
              <span aria-hidden="true" className={`hidden ${lineBreak}`} />
            </>
          )}
          <span
            className={`flex min-w-0 items-center gap-2 ${compactGap} ${narrowDetails} ${desktopDetails}`}
          >
            {linkName ? (
              <Link
                to={CHARACTER_PAGE_PATHS[characterPage]}
                params={{ serverId: character.serverId, characterId: character.characterId }}
                className={`link ${nameClass}`}
              >
                {character.characterName}
              </Link>
            ) : (
              <span className={nameClass}>{character.characterName}</span>
            )}
            {adventureName != null && (
              <AdventureLink
                name={adventureName}
                serverId={character.serverId}
                characterId={character.characterId}
                className="truncate text-xs text-fg-muted"
              />
            )}
            {hasCompactDetails && (
              <span className="hidden shrink-0 max-sm:inline-flex">{compactDetails}</span>
            )}
            {job != null ? (
              <span
                className={`inline-flex min-w-0 items-center gap-2 ${jobGroupPlacement} ${compactDetailVisibility}`}
              >
                <span className={`min-w-0 truncate text-xs text-fg-subtle ${jobWrap}`}>{job}</span>
                {afterJob}
              </span>
            ) : (
              afterJob
            )}
            {showsLevel && (
              <span
                className={`shrink-0 num text-xs text-fg-subtle ${compactDetailVisibility}`}
              >{`Lv ${formatNumber(level)}`}</span>
            )}
          </span>
        </span>
        {narrowStats != null && (
          <span className={`flex items-center gap-2 text-xs ${narrowStatsClassName}`}>
            {narrowStats}
          </span>
        )}
      </span>
    </div>
  )
}
