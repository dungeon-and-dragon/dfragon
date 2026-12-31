import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { WarningCircleIcon } from '@dfragon/ui'
import {
  formatJobName,
  type ScoreView,
  SCORE_TONES,
  toScoreView,
  Portrait
} from '#entities/character'
import { Link } from '@tanstack/react-router'
import type { ChangeEvent, KeyboardEvent, ReactNode } from 'react'
import {
  type CardCharacter,
  type CharacterTier,
  type SearchMode,
  type SlotCard,
  type SlotNotice,
  tierLabels,
  type LookupDraft,
  useLookupDraft,
  type SlotCardKey
} from '#features/capture-search'
import { AdventureLink } from '#widgets/character-table'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import { CandidatePopover } from './CandidatePopover'
import { LookupProgress } from './LookupProgress'
import { NameField } from './NameField'
import { ServerSelect } from '#shared/ui/ServerSelect'
import { SnapshotAdventureField } from './SnapshotAdventureField'
import { SnapshotBadge } from './SnapshotBadge'
import { serverOptions } from '#shared/config/server-options'
import { useServerMenu } from '#shared/ui/useServerMenu'
import { getLookupStep, type LookupStep } from '#pages/multisearch/card-presentation'

const integer = numberFormatter()

const numberClass = 'num font-semibold'
const tagClass = 'badge badge-sm border border-current font-semibold'

const tierClasses: Readonly<Record<CharacterTier, string>> = {
  top: 'text-tier-top',
  ranker: 'text-tier-ranker'
}

const noticeToneClasses: Readonly<Record<SlotNotice['tone'], string>> = {
  failure: 'text-card-failure',
  error: 'text-fg-danger',
  estimate: 'text-fg-warning'
}

export function CharacterRow({
  cardKey,
  card,
  slot,
  seat,
  screen,
  onLookup,
  onPickCandidate,
  onChangeSnapshotAdventure
}: {
  cardKey: SlotCardKey
  card: SlotCard
  slot: number
  seat: ReactNode
  screen: SearchMode
  onLookup: (nickname: string, serverId?: string) => void
  onPickCandidate: (serverId: string) => void
  onChangeSnapshotAdventure: (value: string) => void
}): React.JSX.Element {
  const {
    state,
    character,
    snapshotMark,
    snapshotAdventureInput,
    picker,
    picking = false,
    loading = false
  } = card
  const found = state === 'success' && character != null ? character : undefined
  const draft = useLookupDraft({
    cardKey,
    character,
    nickname: found === undefined ? card.nickname : undefined,
    onLookup
  })
  const serverMenu = useServerMenu()
  const lookupStep = getLookupStep(card)
  const notice: SlotNotice | undefined =
    draft.inputNotice === '' ? card.notice : { text: draft.inputNotice, tone: 'failure' }
  // 찾은 이름을 지우고 Enter를 누른 행은 빈 자리처럼 입력 안내만 보이고 이전 캐릭터 값을 감춘다.
  const shown = draft.inputNotice === '' ? found : undefined
  const estimated = shown !== undefined && notice?.tone === 'estimate'
  const snapshotShown =
    shown !== undefined &&
    !draft.editing &&
    !picking &&
    lookupStep === null &&
    notice?.tone !== 'error'

  return (
    <>
      <td className="max-sm:flex max-sm:min-h-8 max-sm:w-8 max-sm:items-center">{seat}</td>
      {/* 초상화 옆 이름 입력칸이 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다. */}
      <td className="py-0 max-sm:grow max-sm:basis-1/2">
        <div className="flex min-w-0 items-center gap-3 max-sm:flex-wrap max-sm:gap-2">
          <div className={`portrait portrait-sm${shown === undefined ? ' bg-surface' : ''}`}>
            {shown !== undefined && (
              <RowPortrait character={shown} face={screen === 'raid' ? shown.face : undefined} />
            )}
          </div>
          <LookupName
            slot={slot}
            draft={draft}
            vacant={draft.name === '' && !loading}
            onKeyDown={serverMenu.openOnTab}
          />
          <div className="max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:gap-1 max-sm:empty:hidden sm:contents">
            {shown?.tier !== undefined && (
              <span className={`${tagClass} ${tierClasses[shown.tier]}`}>
                {tierLabels[shown.tier]}
              </span>
            )}
            {estimated && (
              <span title={notice?.text} className={`${tagClass} text-fg-warning`}>
                추정
              </span>
            )}
            {picker !== undefined && (
              <CandidatePopover slot={slot} picker={picker} onPick={onPickCandidate} />
            )}
          </div>
        </div>
      </td>
      <td className="max-sm:ml-2 max-sm:flex max-sm:min-h-8 max-sm:items-center">
        <ServerSelect
          label={`${formatNumber(slot)}번 서버`}
          value={draft.serverId}
          options={serverOptions}
          open={serverMenu.open}
          onOpenChange={serverMenu.setOpen}
          onValueChange={draft.changeServer}
        />
      </td>
      <DetailCells
        slot={slot}
        card={card}
        found={shown}
        notice={notice}
        editing={draft.editing}
        lookupStep={lookupStep}
        snapshotAdventureInput={snapshotAdventureInput}
        onChangeSnapshotAdventure={onChangeSnapshotAdventure}
      />
      <td className="max-sm:order-last max-sm:text-right max-sm:empty:hidden">
        {snapshotShown && snapshotMark !== undefined && (
          <SnapshotBadge mark={snapshotMark} screen={screen} />
        )}
      </td>
    </>
  )
}

// 이름 칸은 편집 칸이라 링크로 만들지 않고 초상화로 상세에 간다.
function RowPortrait({
  character,
  face
}: {
  character: CardCharacter
  face: CardCharacter['face']
}): React.JSX.Element {
  const portrait = <Portrait src={character.image} face={face} jobName={character.jobName} />
  if (character.characterId === undefined) {
    return portrait
  }

  return (
    <Link
      to="/c/$serverId/$characterId"
      params={{ serverId: character.serverId, characterId: character.characterId }}
      aria-label={`${character.name} 상세`}
      draggable={false}
      className="absolute inset-0 cursor-pointer rounded-[inherit] focus-ring-inset"
      {...NEW_TAB_LINK}
    >
      {portrait}
    </Link>
  )
}

function LookupName({
  slot,
  draft,
  vacant,
  onKeyDown
}: {
  slot: number
  draft: LookupDraft
  vacant: boolean
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}): React.JSX.Element {
  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    draft.changeName(event.target.value)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      draft.submit()

      return
    }
    onKeyDown(event)
  }

  return (
    <NameField
      vacant={vacant}
      aria-label={`${formatNumber(slot)}번 캐릭터 이름`}
      placeholder={vacant ? '캐릭터 이름' : undefined}
      value={draft.name}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
    />
  )
}

function DetailCells({
  slot,
  card,
  found,
  notice,
  editing,
  lookupStep,
  snapshotAdventureInput,
  onChangeSnapshotAdventure
}: {
  slot: number
  card: SlotCard
  found: CardCharacter | undefined
  notice: SlotNotice | undefined
  editing: boolean
  lookupStep: LookupStep | null
  snapshotAdventureInput: string | undefined
  onChangeSnapshotAdventure: (value: string) => void
}): React.JSX.Element {
  if (lookupStep === '이름 인식' || lookupStep === '캐릭터 검색') {
    return (
      <>
        <td colSpan={3}>
          <LookupProgress slot={slot} step={lookupStep} />
        </td>
        <MissingCell end />
        <MissingCell end />
      </>
    )
  }

  if (found !== undefined && card.picking === true) {
    return (
      <>
        <td colSpan={3}>
          <LookupProgress slot={slot} step="상세 정보 확인" />
        </td>
        <FameCell fame={found.fame} tier={found.tier} />
        <MissingCell end />
      </>
    )
  }

  if (found !== undefined) {
    return (
      <FoundCells
        slot={slot}
        character={found}
        notice={notice}
        editing={editing}
        scorePending={lookupStep === '상세 정보 확인'}
        score={toScoreView(found.card, card.scorePending)}
      />
    )
  }

  return (
    <MissingCharacterCells
      slot={slot}
      notice={notice}
      snapshotAdventureInput={snapshotAdventureInput}
      onChangeSnapshotAdventure={onChangeSnapshotAdventure}
    />
  )
}

function MissingCharacterCells({
  slot,
  notice,
  snapshotAdventureInput,
  onChangeSnapshotAdventure
}: {
  slot: number
  notice: SlotNotice | undefined
  snapshotAdventureInput: string | undefined
  onChangeSnapshotAdventure: (value: string) => void
}): React.JSX.Element {
  if (snapshotAdventureInput !== undefined) {
    return (
      <>
        <td className="max-sm:w-full">
          <SnapshotAdventureField
            slot={slot}
            value={snapshotAdventureInput}
            notice={notice?.text ?? ''}
            onChange={onChangeSnapshotAdventure}
          />
          {notice !== undefined && (
            <div className="mt-1 text-xs sm:hidden">
              <NoticeText notice={notice} />
            </div>
          )}
        </td>
        <MissingCell />
        <MissingCell />
        <MissingCell end />
        <MissingCell end />
      </>
    )
  }

  if (notice === undefined) {
    return (
      <>
        <MissingCell />
        <MissingCell />
        <MissingCell />
        <MissingCell end />
        <MissingCell end />
      </>
    )
  }

  return (
    <>
      <td colSpan={3}>
        <NoticeText notice={notice} />
      </td>
      <MissingCell end />
      <MissingCell end />
    </>
  )
}

function FoundCells({
  slot,
  character,
  notice,
  editing,
  scorePending,
  score
}: {
  slot: number
  character: CardCharacter
  notice: SlotNotice | undefined
  editing: boolean
  scorePending: boolean
  score: ScoreView
}): React.JSX.Element {
  return (
    <>
      <AdventureCell character={character} editing={editing} />
      <GuildCell guildId={character.guildId} guild={character.guild} />
      <td
        data-label="직업"
        title={formatJobName(character.job)}
        className="text-fg-muted max-sm:order-last max-sm:grow"
      >
        {formatJobName(character.job)}
      </td>
      <StatCells
        slot={slot}
        character={character}
        notice={notice}
        scorePending={scorePending}
        score={score}
      />
    </>
  )
}

function AdventureCell({
  character,
  editing
}: {
  character: CardCharacter
  editing: boolean
}): React.JSX.Element {
  if (editing) {
    return (
      <td data-label="모험단" className="text-fg-subtle">
        Enter로 조회
      </td>
    )
  }

  const { adventure, serverId, characterId } = character

  return (
    <td data-label="모험단" title={adventure} className="text-fg-adventure">
      {adventure !== MISSING_VALUE && serverId && characterId ? (
        <AdventureLink
          name={adventure}
          serverId={serverId}
          characterId={characterId}
          openInNewTab
        />
      ) : (
        adventure
      )}
    </td>
  )
}

function GuildCell({
  guildId,
  guild
}: {
  guildId: string | null | undefined
  guild: string | null | undefined
}): React.JSX.Element {
  if (guild == null) {
    return (
      <td data-label="길드" className="text-fg-subtle">
        {MISSING_VALUE}
      </td>
    )
  }

  return (
    <td data-label="길드" className="text-fg-guild">
      {guildId != null ? (
        <Link
          to="/guilds/$guildId"
          params={{ guildId }}
          draggable={false}
          className="link"
          {...NEW_TAB_LINK}
        >
          {guild}
        </Link>
      ) : (
        guild
      )}
    </td>
  )
}

function StatCells({
  slot,
  character,
  notice,
  scorePending,
  score
}: {
  slot: number
  character: CardCharacter
  notice: SlotNotice | undefined
  scorePending: boolean
  score: ScoreView
}): React.JSX.Element {
  if (scorePending) {
    return (
      <td colSpan={2} className="text-right">
        <LookupProgress slot={slot} step="상세 정보 확인" />
      </td>
    )
  }

  if (notice?.tone === 'error') {
    return (
      <td colSpan={2} className="text-right text-xs whitespace-normal">
        <NoticeText notice={notice} />
      </td>
    )
  }

  return (
    <>
      <FameCell fame={character.fame} tier={character.tier} />
      <ScoreCell score={score} />
    </>
  )
}

function FameCell({
  fame,
  tier
}: {
  fame: number | null
  tier: CardCharacter['tier']
}): React.JSX.Element {
  if (fame == null) {
    return (
      <td data-label="명성" className={`text-right ${numberClass} text-fg-subtle`}>
        {MISSING_VALUE}
      </td>
    )
  }

  return (
    <td
      data-label="명성"
      className={`text-right ${numberClass} ${tier !== undefined ? tierClasses[tier] : 'text-game-fame'}`}
    >
      {integer.format(fame)}
    </td>
  )
}

function ScoreCell({ score }: { score: ScoreView }): React.JSX.Element {
  const { value, tone, approximate, description } = score

  return (
    <td data-label="점수" className="text-right">
      {value != null ? (
        <span
          title={description}
          className={`${numberClass}${tone !== null ? ` ${SCORE_TONES[tone]}` : ''}${approximate ? ' border-0 border-b border-dotted border-fg-subtle' : ''}`}
        >
          {integer.format(value)}
        </span>
      ) : (
        <span title={description} className={`${numberClass} text-fg-subtle`}>
          {MISSING_VALUE}
        </span>
      )}
    </td>
  )
}

function MissingCell({ end = false }: { end?: boolean }): React.JSX.Element {
  return (
    <td className={`max-sm:hidden text-fg-subtle${end ? ` text-right ${numberClass}` : ''}`}>
      {MISSING_VALUE}
    </td>
  )
}

function NoticeText({ notice }: { notice: SlotNotice }): React.JSX.Element {
  return (
    <span
      title={notice.text}
      className={`overflow-hidden text-ellipsis ${noticeToneClasses[notice.tone]}`}
    >
      <WarningCircleIcon className="mr-2 inline-block size-icon-sm align-middle" />
      {notice.text}
    </span>
  )
}
