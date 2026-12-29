import { formatNumber } from '@dfragon/lib/number-format'
import { Collapsible, MotionChevron } from '@dfragon/ui'
import { type ReactNode, useRef, useState } from 'react'
import type { ActivitySummary, AdventureActivity } from '#entities/adventure-guild'
import anton from '#shared/assets/clear-content-backgrounds/anton.webp'
import apocalypse from '#shared/assets/clear-content-backgrounds/apocalypse.webp'
import asrahan from '#shared/assets/clear-content-backgrounds/asrahan.webp'
import awakenedForest from '#shared/assets/clear-content-backgrounds/awakened-forest.webp'
import darkIsland from '#shared/assets/clear-content-backgrounds/dark-island.webp'
import dimensionCorridor from '#shared/assets/clear-content-backgrounds/dimension-corridor.webp'
import diregie from '#shared/assets/clear-content-backgrounds/diregie.webp'
import gaeBolg from '#shared/assets/clear-content-backgrounds/gae-bolg.webp'
import inae from '#shared/assets/clear-content-backgrounds/inae.webp'
import ispins from '#shared/assets/clear-content-backgrounds/ispins.webp'
import luke from '#shared/assets/clear-content-backgrounds/luke.webp'
import sirocco from '#shared/assets/clear-content-backgrounds/sirocco.webp'
import venus from '#shared/assets/clear-content-backgrounds/venus.webp'
import season6 from '#shared/assets/season-raid-backgrounds/season-6.webp'
import season7 from '#shared/assets/season-raid-backgrounds/season-7.webp'
import season8 from '#shared/assets/season-raid-backgrounds/season-8.webp'
import season10 from '#shared/assets/season-raid-backgrounds/season-10.webp'
import season11 from '#shared/assets/season-raid-backgrounds/season-11.webp'
import { useArrowNudge } from './animations/useArrowNudge'
import { useAdventureActivity } from './api/useAdventureActivity'

const HARD_BADGE = 'badge bg-danger-weak text-fg-danger'
// 깨어난 숲의 극은 레이드 하드와 같은 어려운 단계다.
const HARD_STAGES = new Set(['하드', '극'])
const MUTED_LABEL = 'text-xs font-medium text-fg-muted'
const ROW =
  'relative mb-1 flex min-h-12 items-center gap-2 overflow-hidden rounded-control bg-control px-4 py-1 max-md:px-2'
const SHADE =
  'absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-canvas)_95%,transparent)_0%,color-mix(in_srgb,var(--color-canvas)_70%,transparent)_35%,color-mix(in_srgb,var(--color-canvas)_50%,transparent)_55%,color-mix(in_srgb,var(--color-canvas)_90%,transparent)_75%,color-mix(in_srgb,var(--color-canvas)_95%,transparent)_100%)]'

// 레이드와 레기온 이름은 겹치지 않아 이름으로 고른다. 미카엘라, 나벨, 기계 혁명(폭룡왕 바칼), 혼돈의 오즈마,
// 프레이-이시스는 그 레이드가 나온 시즌 배경과 같은 원본이고, 아스라한은 안개신 레이드 그림이다.
const BACKGROUNDS = new Map<string, string>([
  ['무너진 성자 미카엘라', season11],
  ['디레지에 레이드', diregie],
  ['이내 황혼전', inae],
  ['만들어진 신 나벨', season10],
  ['아스라한', asrahan],
  ['기계 혁명', season8],
  ['혼돈의 오즈마', season7],
  ['무형의 시로코', sirocco],
  ['프레이-이시스', season6],
  ['루크', luke],
  ['안톤', anton],
  ['코드네임 게이볼그', gaeBolg],
  ['아포칼립스', apocalypse],
  ['베누스', venus],
  ['깨어난 숲', awakenedForest],
  ['어둑섬', darkIsland],
  ['차원회랑', dimensionCorridor],
  ['이스핀즈', ispins]
])

const KIND_LABELS = { raid: '레이드', legion: '레기온' } as const

const PAST_TOGGLE =
  'inline-flex h-[36px] cursor-pointer items-center justify-center gap-1 rounded-full px-2 text-xs text-fg-muted transition-colors hover:text-fg focus-ring'

// 단계마다 칸을 정해 줄이 달라도 같은 단계가 세로로 맞는다. 단계가 없는 횟수는 맨 오른쪽 칸에 둔다.
// 횟수는 네 자리(쉼표까지 5글자)까지 들어온다고 보고 숫자 칸 폭을 정해 라벨도 세로로 맞춘다.
const STAGE_SLOTS = [0, 1, 2] as const
const STAGE_SLOT = 'flex w-[136px] flex-col items-end max-md:w-[64px]'

type StageCount = Readonly<{ stage: string | null; count: number }>

type ClearRow = Readonly<{
  key: string
  kind: keyof typeof KIND_LABELS
  name: string
  stages: readonly StageCount[]
  releasedAt: number | null
}>

// 레기온은 단계 없이 `깨어난 숲(극)`처럼 이름 뒤 괄호에 단계를 적는다.
const LEGION_STAGE = /^(.+)\((극|일반)\)$/

function toReleasedAt(releasedAt: string | null | undefined): number | null {
  if (releasedAt == null) {
    return null
  }

  const timestamp = Date.parse(releasedAt)

  if (!Number.isFinite(timestamp)) {
    return null
  }

  return timestamp
}

function earlierReleasedAt(a: number | null, b: number | null): number | null {
  if (a === null) {
    return b
  }

  if (b === null) {
    return a
  }

  return Math.min(a, b)
}

function splitLegionName(name: string): { name: string; stage: string | null } {
  const match = LEGION_STAGE.exec(name)

  if (match === null) {
    return { name, stage: null }
  }

  return { name: match[1]!, stage: match[2]! }
}

type ClearRowDraft = Omit<ClearRow, 'stages' | 'releasedAt'> & {
  stages: StageCount[]
  releasedAt: number | null
}

// API가 출시 순서와 단계 순서로 정렬해 주므로, 같은 컨텐츠의 단계를 나온 순서대로 한 줄에 모은다.
function toClearRows({ raids, legions }: ActivitySummary): ClearRow[] {
  const rows = new Map<string, ClearRowDraft>()

  function add(
    kind: ClearRow['kind'],
    name: string,
    stage: string | null,
    count: number,
    releasedAt: string | null | undefined
  ): void {
    const key = `${kind}/${name}`
    const row = rows.get(key) ?? { key, kind, name, stages: [], releasedAt: null }

    row.stages.push({ stage, count })
    row.releasedAt = earlierReleasedAt(row.releasedAt, toReleasedAt(releasedAt))
    rows.set(key, row)
  }

  for (const { name, raid = name, stage = null, count, releasedAt } of raids) {
    add('raid', raid, stage, count, releasedAt)
  }

  for (const legion of legions) {
    const { name, stage } = splitLegionName(legion.name)
    add('legion', name, stage, legion.count, legion.releasedAt)
  }

  return [...rows.values()]
}

// 같은 줄의 단계 가운데 가장 이른 처음 본 클리어 시각이 고른 시즌 시작보다 앞이면 지난 시즌 컨텐츠로 본다.
function isPastSeasonContent({ releasedAt }: ClearRow, seasonStartsAt: number): boolean {
  return releasedAt !== null && releasedAt < seasonStartsAt
}

function stageSlotOf(stage: string | null): number {
  if (stage !== null && HARD_STAGES.has(stage)) {
    return 0
  }

  if (stage === '일반') {
    return 1
  }

  return 2
}

function StageCountItem({ stage, count }: StageCount): React.JSX.Element {
  const label = stage ?? '클리어'

  return (
    <span className="inline-flex items-center gap-1 max-md:flex-col max-md:items-end max-md:gap-0">
      <span className={HARD_STAGES.has(label) ? HARD_BADGE : MUTED_LABEL}>{label}</span>
      <span className="num inline-block min-w-[5ch] whitespace-nowrap text-right text-xl font-semibold max-md:text-base">
        {formatNumber(count)}
      </span>
    </span>
  )
}

function renderRows({ children }: { children?: ReactNode }) {
  return <>{children}</>
}

function ClearRowItem({ row }: { row: ClearRow }): React.JSX.Element {
  const background = BACKGROUNDS.get(row.name)

  return (
    <div className={ROW}>
      {background !== undefined && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-[center_20%]"
            style={{ backgroundImage: `url("${background}")` }}
          />
          <span aria-hidden="true" className={SHADE} />
        </>
      )}
      <span className={`relative ${MUTED_LABEL} shrink-0 max-md:hidden`}>
        {KIND_LABELS[row.kind]}
      </span>
      <span className="relative min-w-0 flex-1 font-semibold">{row.name}</span>
      <span className="relative flex shrink-0 items-center">
        {STAGE_SLOTS.map((slot) => {
          const stages = row.stages.filter(({ stage }) => stageSlotOf(stage) === slot)

          if (stages.length === 0) {
            return <span key={slot} aria-hidden="true" className={STAGE_SLOT} />
          }

          return (
            <span key={slot} className={STAGE_SLOT}>
              {stages.map((stage) => (
                <StageCountItem key={stage.stage} {...stage} />
              ))}
            </span>
          )
        })}
      </span>
    </div>
  )
}

function PastContentToggle({
  count,
  shown,
  onToggle
}: {
  count: number
  shown: boolean
  onToggle: () => void
}): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const arrowRef = useRef<HTMLSpanElement>(null)

  useArrowNudge(buttonRef, arrowRef, shown ? -1 : 1)

  return (
    <div className="flex justify-center px-4 pb-3">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={shown}
        aria-label={
          shown ? '지난 시즌 컨텐츠 접기' : `지난 시즌 컨텐츠 ${formatNumber(count)}개 보기`
        }
        onClick={onToggle}
        className={PAST_TOGGLE}
      >
        지난 시즌
        <span ref={arrowRef} className="inline-flex">
          <MotionChevron variant="flip" open={shown} className="size-icon-sm" />
        </span>
      </button>
    </div>
  )
}

export function SeasonClears({
  adventureName,
  season
}: {
  adventureName: string
  season: number | undefined
}): React.JSX.Element | null {
  const result = useAdventureActivity(adventureName, season)

  return (
    <SeasonClearsView
      activity={result.status === 'success' && !result.previous ? result.value : undefined}
    />
  )
}

export function SeasonClearsView({
  activity
}: {
  activity: AdventureActivity | undefined
}): React.JSX.Element | null {
  const [showsPast, setShowsPast] = useState(false)
  if (activity === undefined) {
    return null
  }

  const { summary, season: range } = activity
  const rows = toClearRows(summary)
  if (rows.length === 0) {
    return null
  }

  const seasonStartsAt = range !== null ? Date.parse(range.startsAt) : Number.NEGATIVE_INFINITY
  const pastCount = rows.filter((row) => isPastSeasonContent(row, seasonStartsAt)).length
  // 모든 행이 접힐 때는 목록 위아래 여백도 첫 행과 마지막 행 안에서 함께 줄인다.
  const listSpacing = pastCount === rows.length ? 'py-0 *:first:*:mt-3 *:last:*:mb-3' : 'pt-3 pb-2'

  function togglePast(): void {
    setShowsPast((shows) => !shows)
  }

  return (
    <section aria-label="시즌 클리어" className="section min-w-0">
      <ul className={`m-0 flex list-none flex-col px-4 empty:hidden ${listSpacing}`}>
        {rows.map((row) => {
          if (!isPastSeasonContent(row, seasonStartsAt)) {
            return (
              <li key={row.key}>
                <ClearRowItem row={row} />
              </li>
            )
          }

          return (
            <Collapsible.Root key={row.key} open={showsPast} render={renderRows}>
              <Collapsible.Panel render={<li />}>
                <ClearRowItem row={row} />
              </Collapsible.Panel>
            </Collapsible.Root>
          )
        })}
      </ul>
      {pastCount > 0 && (
        <PastContentToggle count={pastCount} shown={showsPast} onToggle={togglePast} />
      )}
    </section>
  )
}
