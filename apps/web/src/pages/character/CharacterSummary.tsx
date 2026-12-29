import { Button, Popover, RefreshIcon } from '@dfragon/ui'
import { type FocusEvent, type ReactNode, useState } from 'react'
import {
  type CharacterDetailView,
  type CharacterIdentity,
  characterImageUrl,
  displayJobName,
  formatStatValue,
  SCORE_TONES,
  toScoreView,
  ServerBadge,
  characterDisplayOf,
  Portrait
} from '#entities/character'
import { useRefreshCharacterDetail } from '#entities/character-detail'
import { ClientOnly, Link } from '@tanstack/react-router'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { FavoriteToggle } from '#features/favorite-character'
import { useRefreshingNow } from '#shared/lib/useRefreshingNow'
import { formatSeoulDateTime, formatTimeAgo } from '#shared/lib/time-format'
import { AdventureRosterControl } from './AdventureRosterControl'
import { BuffStrip } from './tabs/buff/BuffStrip'
import { buffViewOf } from './tabs/buff/buff-view'

const integer = new Intl.NumberFormat('ko-KR')

// API도 마지막으로 받은 지 1분 안의 강제 갱신에는 Neople을 다시 부르지 않고 받아 둔 응답을 준다.
const REFRESH_INTERVAL_MS = 60_000

const SUMMARY =
  'site-panel section grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 md:grid-cols-[auto_minmax(0,260px)_1fr_auto] md:gap-6 md:px-3 xl:grid-cols-[auto_minmax(0,320px)_1fr_auto]'
const IDENTITY = 'flex min-w-0 flex-col gap-2 max-md:col-span-2'
const STATS =
  'grid grid-cols-[auto_auto] items-start justify-items-start gap-x-8 gap-y-3 max-md:col-span-2 md:flex md:flex-wrap md:gap-x-4 xl:gap-x-6'
const STAT = 'stat items-start whitespace-nowrap xl:min-w-[104px] max-md:[&_.stat-value]:text-sm'
const REFRESH = 'flex flex-col items-center gap-1 justify-self-end'
const LINE = 'flex min-w-0 flex-wrap items-center gap-2'
const MIST_VALUE = 'flex items-center md:h-(--text-xl--line-height)'
const MIST_LEVEL = 'num flex items-baseline gap-1 text-sm font-semibold text-fg'
const MIST_LEVEL_PREFIX = 'font-sans text-xs font-normal text-fg-subtle'
const MIST_TRIGGER =
  'stat focus-ring -mx-2 -my-1 cursor-pointer items-start whitespace-nowrap rounded-control px-2 py-1 text-left text-fg hover:bg-surface data-[popup-open]:bg-surface'

export function CharacterSummary({
  detail,
  onCharacterChange
}: {
  detail: CharacterDetailView
  onCharacterChange: (character: CharacterIdentity) => void
}): React.JSX.Element {
  const { character } = detail
  const buff = buffViewOf(detail)
  const favorite = characterDisplayOf(detail)
  const job = displayJobName(character, detail.card?.role ?? null)
  const { refresh, refreshing } = useRefreshCharacterDetail()
  const { lastSuccessfulFetchAt } = detail.freshness

  function refreshCharacter(): void {
    refresh({ serverId: character.serverId, characterId: character.characterId })
  }

  const affiliations = [
    {
      id: 'adventure',
      name: character.adventureName,
      tone: 'text-fg-adventure',
      link: character.adventureName != null && (
        <AdventureRosterControl
          name={character.adventureName}
          character={character}
          onCharacterChange={onCharacterChange}
        />
      )
    },
    {
      id: 'guild',
      name: character.guildName,
      tone: 'text-fg-guild',
      link: character.guildId != null && (
        <Link
          to="/guilds/$guildId"
          params={{ guildId: character.guildId }}
          className="link text-fg-guild"
        >
          {character.guildName}
        </Link>
      )
    }
  ].filter((affiliation) => affiliation.name != null)

  return (
    <section aria-label="캐릭터 요약" aria-busy={refreshing || undefined} className={SUMMARY}>
      <div className="portrait portrait-lg">
        <Portrait src={characterImageUrl(character)} />
      </div>
      <div className={IDENTITY}>
        <div className="flex items-start gap-2">
          <h1 className="screen-title min-w-0 flex-1">
            {character.characterName ?? MISSING_VALUE}
          </h1>
          {favorite != null && <FavoriteToggle character={favorite} />}
        </div>
        <div className={LINE}>
          <ServerBadge serverId={character.serverId} />
          {affiliations.map(({ id, name, tone, link }, index) => (
            <div key={id} className="inline-flex items-center gap-2">
              {index > 0 && <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />}
              {link || <span className={tone}>{name}</span>}
            </div>
          ))}
        </div>
        {(job != null || character.level != null) && (
          <div className={LINE}>
            {job != null && <span className="text-fg-muted">{job}</span>}
            {character.level != null && (
              <span className="num text-fg-subtle">{`Lv ${character.level}`}</span>
            )}
          </div>
        )}
      </div>
      <div className={STATS}>
        <FameStat fame={character.fame} />
        <ScoreStat card={detail.card} />
        <CharacterSummaryEnhancements mistAssimilation={detail.mistAssimilation}>
          {buff !== null && <BuffStrip view={buff} character={character} />}
        </CharacterSummaryEnhancements>
      </div>
      {/* 상대 시각은 서버와 브라우저가 그리는 시점이 달라 브라우저에서만 표시한다. */}
      <ClientOnly>
        <RefreshControl
          key={lastSuccessfulFetchAt}
          fetchedAt={lastSuccessfulFetchAt}
          refreshing={refreshing}
          onRefresh={refreshCharacter}
        />
      </ClientOnly>
    </section>
  )
}

// 받은 시각이 바뀌면 이전 시각의 타이머를 버리도록 받은 시각을 key로 다시 그린다.
function RefreshControl({
  fetchedAt,
  refreshing,
  onRefresh
}: {
  fetchedAt: string
  refreshing: boolean
  onRefresh: () => void
}): React.JSX.Element {
  const now = useRefreshingNow(Date.parse(fetchedAt))
  const justFetched = now - Date.parse(fetchedAt) < REFRESH_INTERVAL_MS

  return (
    <div className={REFRESH}>
      <Button
        size="sm"
        variant="secondary"
        disabled={refreshing || justFetched}
        onClick={onRefresh}
      >
        <RefreshIcon
          className={`size-icon-sm ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
        />
        {refreshing ? '받는 중' : '갱신'}
      </Button>
      <time
        dateTime={fetchedAt}
        title={formatSeoulDateTime(fetchedAt, now)}
        className="text-xs whitespace-nowrap text-fg-subtle"
      >
        {justFetched ? '방금 전' : formatTimeAgo(fetchedAt, now)}
      </time>
    </div>
  )
}

// 요약과 같은 칸 크기로 그려, 받은 뒤 요약이 들어와도 아래 탭 줄이 움직이지 않게 한다.
export function CharacterSummarySkeleton(): React.JSX.Element {
  return (
    <div aria-hidden="true" className={SUMMARY}>
      <span className="skeleton portrait-lg rounded-portrait" />
      <div className={IDENTITY}>
        <span className="skeleton-text max-w-full w-[160px]" />
        <span className="skeleton-text max-w-full w-[200px]" />
        <span className="skeleton-text max-w-full w-[140px]" />
      </div>
      <div className={STATS}>
        {[0, 1].map((stat) => (
          <div key={stat} className={STAT}>
            <span className="flex h-(--text-xs--line-height) items-center">
              <span className="skeleton-text skeleton-text-xs w-[40px]" />
            </span>
            <span className="flex h-(--text-sm--line-height) items-center md:h-(--text-xl--line-height)">
              <span className="skeleton-text w-[96px] max-md:w-16" />
            </span>
          </div>
        ))}
        <span aria-hidden="true" className="my-auto h-8 w-px shrink-0 bg-line max-md:hidden" />
        {['w-[48px]', 'w-[72px]'].map((widthClass) => (
          <div key={widthClass} className="stat items-start whitespace-nowrap">
            <span className="flex h-(--text-xs--line-height) items-center">
              <span className="skeleton-text skeleton-text-xs w-[40px]" />
            </span>
            <span className="flex h-(--text-sm--line-height) items-center md:h-(--text-xl--line-height)">
              <span className={`skeleton-text ${widthClass}`} />
            </span>
          </div>
        ))}
      </div>
      <div className={REFRESH}>
        <span className="skeleton h-control-sm w-[76px]" />
        <span className="skeleton-text skeleton-text-xs w-[48px]" />
      </div>
    </div>
  )
}

function FameStat({ fame }: { fame: number | null }): React.JSX.Element {
  return (
    <div className={STAT}>
      <span className="stat-label">명성</span>
      {fame != null ? (
        <span className="stat-value text-game-fame">{integer.format(fame)}</span>
      ) : (
        <span className="stat-value text-fg-subtle">{MISSING_VALUE}</span>
      )}
    </div>
  )
}

function ScoreStat({ card }: { card: CharacterDetailView['card'] }): React.JSX.Element {
  const { label, tone, value, approximate, description } = toScoreView(card)
  const toneClass = tone !== null ? SCORE_TONES[tone] : ''
  const approximateClass = approximate ? 'border-0 border-b border-dotted border-fg-subtle' : ''

  return (
    <div className={STAT}>
      <span className="stat-label">{label}</span>
      {value != null ? (
        <span title={description} className={`stat-value ${toneClass} ${approximateClass}`}>
          {integer.format(value)}
        </span>
      ) : (
        <span title={description} className="stat-value text-fg-subtle">
          {MISSING_VALUE}
        </span>
      )}
    </div>
  )
}

type MistAssimilation = NonNullable<CharacterDetailView['mistAssimilation']>

function formatMistValue(value: number | string): string {
  const formatted = formatStatValue(value)

  if (formatted === '0' || formatted.startsWith('+') || formatted.startsWith('-')) {
    return formatted
  }

  return `+${formatted}`
}

function MistAssimilationStat({ mist }: { mist: MistAssimilation }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const statusRows = mist.status.flatMap(({ name, value }) =>
    name != null && value != null ? [{ name, value }] : []
  )

  const content = (
    <>
      <span className="stat-label">안개 융화</span>
      <span className={MIST_VALUE}>
        <span className={MIST_LEVEL}>
          <span className={MIST_LEVEL_PREFIX}>Lv.</span>
          {mist.level}
        </span>
      </span>
    </>
  )

  if (statusRows.length === 0) {
    return <div className="stat items-start whitespace-nowrap">{content}</div>
  }

  function handleFocus(event: FocusEvent<HTMLElement>): void {
    if (event.currentTarget.matches(':focus-visible')) {
      setOpen(true)
    }
  }

  function handleBlur(): void {
    setOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`안개 융화 Lv. ${mist.level}`}
        openOnHover
        delay={0}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={MIST_TRIGGER}
      >
        {content}
      </Popover.Trigger>
      <Popover.Popup
        initialFocus={false}
        finalFocus={false}
        sideOffset={8}
        render={<div className="w-[min(280px,var(--available-width))]" />}
      >
        <div className="max-h-(--available-height) overflow-y-auto px-4 pb-3 text-sm">
          <div className="flex h-control-md items-center justify-between gap-4 border-b border-line">
            <Popover.Title>안개 융화</Popover.Title>
            <span className="num text-xs text-fg-muted">Lv. {mist.level}</span>
          </div>
          <dl className="pt-2">
            {statusRows.map(({ name, value }) => (
              <div
                key={name}
                className="flex min-h-control-xs items-center justify-between gap-4 py-1"
              >
                <dt className="text-fg-muted">{name}</dt>
                <dd className="num font-semibold">{formatMistValue(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Popover.Popup>
    </Popover.Root>
  )
}

export function CharacterSummaryEnhancements({
  mistAssimilation,
  children
}: {
  mistAssimilation: CharacterDetailView['mistAssimilation']
  children?: ReactNode
}): React.JSX.Element | null {
  const hasMist = mistAssimilation?.level != null
  if (!hasMist && !children) {
    return null
  }

  return (
    <>
      <span aria-hidden="true" className="my-auto h-8 w-px shrink-0 bg-line max-md:hidden" />
      {hasMist && <MistAssimilationStat mist={mistAssimilation} />}
      {children}
    </>
  )
}
