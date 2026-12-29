import { Button, RefreshIcon, Tabs } from '@dfragon/ui'
import { useRef, useState } from 'react'
import {
  characterImageUrl,
  displayJobName,
  formatPoint,
  Portrait,
  SCORE_TONES,
  ServerBadge,
  toScoreView
} from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import {
  BOARD_HISTORY_DATA,
  type BoardHistoryData,
  type BoardHistoryRecord
} from './history.fixture'
import {
  BoardNameChanges,
  formatRecordDate,
  formatRecordTitle,
  formatSignedDelta,
  OtherChangedTags,
  RecordChangesList
} from './HistoryChangeList'
import { HistoryChartsStrip } from './HistoryCharts'

const integer = new Intl.NumberFormat('ko-KR')

const CHARACTER_TABS = [
  { id: 'equipment', label: '장비' },
  { id: 'skill', label: '스킬' },
  { id: 'avatar', label: '아바타' },
  { id: 'buff', label: '버프 강화' },
  { id: 'status', label: '스탯' },
  { id: 'history', label: '이력' },
  { id: 'simulator', label: '장비 시뮬레이터' }
] as const

const DELTA_TONES = {
  up: 'text-game-increase',
  down: 'text-game-decrease'
} as const

function DeltaInline({
  delta
}: {
  delta: Readonly<{ text: string; direction: 'up' | 'down' }> | null
}): React.JSX.Element | null {
  if (delta === null) {
    return null
  }

  return (
    <span className={`num text-xs font-medium ${DELTA_TONES[delta.direction]}`}>{delta.text}</span>
  )
}

function CharacterBoardShell({
  latestScore,
  children
}: {
  latestScore: number | null
  children: React.JSX.Element
}): React.JSX.Element {
  const detail = storyCharacterDetail('dealer')
  const { character } = detail
  const job = displayJobName(character, detail.card?.role ?? null)
  const score = toScoreView(detail.card)
  const displayScore = score.value ?? latestScore
  const scoreTone = SCORE_TONES[detail.card?.role === 'buffer' ? 'buffer' : 'dealer']

  return (
    <StorySearchFrame path={`/c/${character.serverId}/${character.characterId}?tab=history`}>
      <div className="site-panels">
        <section
          aria-label="캐릭터 요약"
          className="site-panel section grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 md:grid-cols-[auto_minmax(0,320px)_1fr_auto] md:gap-6 md:px-3"
        >
          <div className="portrait portrait-lg">
            <Portrait src={characterImageUrl(character)} />
          </div>
          <div className="flex min-w-0 flex-col gap-2 max-md:col-span-2">
            <h1 className="screen-title min-w-0 truncate">{character.characterName}</h1>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <ServerBadge serverId={character.serverId} />
              <span className="text-fg-adventure">{character.adventureName}</span>
              <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
              <span className="text-fg-guild">{character.guildName}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {job !== null && <span className="text-fg-muted">{job}</span>}
              {character.level !== null && (
                <span className="num text-fg-subtle">{`Lv ${character.level}`}</span>
              )}
            </div>
          </div>
          <div className="flex gap-6 max-md:col-span-2 max-md:flex-wrap max-md:gap-3">
            <div className="stat min-w-[104px] items-start whitespace-nowrap max-md:min-w-0">
              <span className="stat-label">명성</span>
              <span className="stat-value text-game-fame">
                {character.fame !== null ? integer.format(character.fame) : '-'}
              </span>
            </div>
            <div className="stat min-w-[104px] items-start whitespace-nowrap max-md:min-w-0">
              <span className="stat-label">{score.label}</span>
              <span className={`stat-value ${scoreTone}`}>
                {displayScore !== null ? integer.format(displayScore) : '-'}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-1 justify-self-end">
            <Button variant="secondary" size="sm" type="button">
              <RefreshIcon className="size-icon-sm" />
              갱신
            </Button>
            <time className="text-2xs text-fg-subtle">54분 전</time>
          </div>
        </section>

        <Tabs.Root value="history" className="site-panel section flex flex-col py-0">
          <Tabs.List aria-label="캐릭터 정보">
            {CHARACTER_TABS.map(({ id, label }) => (
              <Tabs.Tab key={id} value={id}>
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value="history" className="min-h-[360px] text-sm focus-ring-inset">
            {children}
          </Tabs.Panel>
        </Tabs.Root>
      </div>
    </StorySearchFrame>
  )
}

function FeedMetricCell({
  label,
  value,
  tone,
  delta
}: {
  label: string
  value: string
  tone?: string
  delta: Readonly<{ text: string; direction: 'up' | 'down' }> | null
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-0">
      <div className="flex items-baseline gap-1 whitespace-nowrap">
        <span className="text-2xs text-fg-subtle">{label}</span>
        <DeltaInline delta={delta} />
      </div>
      <span className={`num text-sm font-semibold whitespace-nowrap ${tone ?? 'text-fg'}`}>
        {value}
      </span>
    </div>
  )
}

function FeedRecordCard({
  record,
  previous,
  selected,
  scoreLabel,
  scoreTone,
  registerRef,
  onSelect
}: {
  record: BoardHistoryRecord
  previous: BoardHistoryRecord | undefined
  selected: boolean
  scoreLabel: string
  scoreTone: string
  registerRef: (observedAt: string, element: HTMLElement | null) => void
  onSelect: (observedAt: string) => void
}): React.JSX.Element {
  const fameDelta = formatSignedDelta(record.fame, previous?.fame)
  const scoreDelta = formatSignedDelta(record.score, previous?.score)
  const setDelta = formatSignedDelta(record.setPoint, previous?.setPoint, formatPoint)
  const mistDelta = formatSignedDelta(record.mistLevel, previous?.mistLevel)

  function handleRef(element: HTMLElement | null): void {
    registerRef(record.observedAt, element)
  }

  function handleClick(): void {
    onSelect(record.observedAt)
  }

  return (
    <article
      ref={handleRef}
      className={`relative border-b border-line last:border-b-0 ${selected ? 'before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:bg-signal' : ''}`}
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={handleClick}
        className={`flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left transition-colors focus-ring-inset max-md:flex-col max-md:items-stretch max-md:gap-2 ${record.first ? '' : 'border-b border-line'} ${selected ? 'bg-inset' : 'bg-surface hover:bg-inset'}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <time
            dateTime={record.observedAt}
            title={formatRecordTitle(record.observedAt)}
            className="text-sm font-semibold whitespace-nowrap tabular-nums text-fg"
          >
            {formatRecordDate(record.observedAt)}
          </time>
          {record.first && (
            <span className="badge border border-line bg-canvas text-fg-muted">첫 저장</span>
          )}
          <OtherChangedTags sections={record.otherChangedSections} onTintedSurface />
        </div>
        <div className="grid shrink-0 grid-cols-[120px_156px_112px_88px] gap-x-4 gap-y-2 max-md:grid-cols-4 max-sm:grid-cols-[1fr_1.35fr_1fr_0.75fr] max-sm:gap-x-2">
          <FeedMetricCell
            label="명성"
            value={integer.format(record.fame)}
            tone="text-game-fame"
            delta={fameDelta}
          />
          <FeedMetricCell
            label={scoreLabel}
            value={integer.format(record.score)}
            tone={scoreTone}
            delta={scoreDelta}
          />
          <FeedMetricCell label="세트" value={formatPoint(record.setPoint)} delta={setDelta} />
          <FeedMetricCell label="안개" value={`Lv ${record.mistLevel}`} delta={mistDelta} />
        </div>
      </button>
      <RecordChangesList record={record} showFirstRow={false} />
    </article>
  )
}

const RECENT_HISTORY_LIMIT = 10

export function HistoryFeedBoard({
  data = BOARD_HISTORY_DATA
}: {
  data?: BoardHistoryData
}): React.JSX.Element {
  const recentRecords = data.records.slice(0, RECENT_HISTORY_LIMIT)
  const [selectedAt, setSelectedAt] = useState(recentRecords[0]?.observedAt ?? '')
  const recordRefs = useRef(new Map<string, HTMLElement>())
  const scoreTone = SCORE_TONES[data.role]
  const scoreColor = data.role === 'buffer' ? 'var(--color-score-buffer)' : 'var(--color-chart-1)'

  function selectFromChart(observedAt: string): void {
    setSelectedAt(observedAt)
    recordRefs.current.get(observedAt)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  function registerCardRef(observedAt: string, element: HTMLElement | null): void {
    if (element !== null) {
      recordRefs.current.set(observedAt, element)
    } else {
      recordRefs.current.delete(observedAt)
    }
  }

  return (
    <CharacterBoardShell latestScore={recentRecords[0]?.score ?? null}>
      <div>
        <HistoryChartsStrip
          records={recentRecords}
          selectedAt={selectedAt}
          scoreLabel={data.scoreLabel}
          scoreColor={scoreColor}
          onSelect={selectFromChart}
        />
        <h2 className="section-title">
          히스토리
          <span className="section-title-count">{recentRecords.length}</span>
        </h2>
        <div>
          {recentRecords.map((record, index) => (
            <FeedRecordCard
              key={record.observedAt}
              record={record}
              previous={data.records[index + 1]}
              selected={record.observedAt === selectedAt}
              scoreLabel={data.scoreLabel}
              scoreTone={scoreTone}
              registerRef={registerCardRef}
              onSelect={setSelectedAt}
            />
          ))}
        </div>
        <BoardNameChanges changes={data.nameChanges} />
      </div>
    </CharacterBoardShell>
  )
}
