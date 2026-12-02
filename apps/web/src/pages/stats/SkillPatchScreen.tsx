import {
  type SkillIconImage,
  type SkillMarks,
  type SkillWindow,
  type SkillWindowCatalog,
  SkillSprite,
  skillMarkOf,
  skillWindowByPicks,
  useSkillWindowCatalog
} from '#entities/catalog'
import { type FameRankingFilter, type SkillStats, useSkillStatsSnapshot } from '#entities/ranking'
import { RankingFilterBox } from '#widgets/ranking-filter'
import { StatsTabs } from '#widgets/stats-tabs'
import { formatPoints, type Trend } from '#shared/lib/point-change'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import { PageNote } from '#shared/ui/PageNote'
import { formatShare } from './set-stats-bars'
import {
  SKILL_PATCH_DATES,
  type SkillPatchBoard,
  type SkillPatchRow,
  type SkillPatchUpgrade,
  skillPatchBoardOf,
  type UpgradeRateChange
} from './skill-patch-board'
import { skillStatsGrowOf } from './skill-stats-board'

const SKILL_FAILED = '스킬 통계를 받지 못했습니다.'
const FEW_SAMPLES = '표본이 20명 미만입니다.'
const NO_AFTER = '패치 후 통계가 아직 없습니다.'
const HEADING = 'section-title'
const SKILL_ICON = 'relative size-game-icon shrink-0 select-none'
const EMPTY_ICON = `${SKILL_ICON} box-border rounded-control border border-line-strong bg-inset`
const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_420px] divide-x divide-line text-sm @max-[56rem]:grid-cols-1 @max-[56rem]:divide-x-0 @max-[56rem]:divide-y'
const RAIL =
  "relative block h-[6px] before:absolute before:inset-x-0 before:top-1/2 before:-mt-[0.5px] before:h-px before:bg-inset before:content-['']"
const MARK_SIZE: Readonly<Record<keyof SkillMarks, string>> = {
  evolution: 'size-[17px]',
  enhancement: 'size-[18px]'
}
const TREND_TEXT: Readonly<Record<Trend, string>> = {
  up: 'text-chart-1',
  down: 'text-chart-8',
  flat: 'text-fg-muted'
}
const TREND_BAR: Readonly<Record<Trend, string>> = {
  up: 'bg-chart-1',
  down: 'bg-chart-8',
  flat: 'bg-chart-base'
}
const TREND_SIGN: Readonly<Record<Trend, string>> = { up: '+', down: '-', flat: '' }

const integer = new Intl.NumberFormat('ko-KR')

type PatchView = Readonly<{
  board: SkillPatchBoard
  marks: SkillMarks
  samples: readonly Readonly<{ date: string; sampleSize: number }>[]
}>

const LOADING = { status: 'loading' } as const

function windowOf(catalog: SkillWindowCatalog, jobGrowName: string): SkillWindow | null {
  return skillWindowByPicks(catalog, { jobGrowName }, () => null)
}

// 스킬 창 데이터를 받지 못했거나 그 전직의 배치가 없으면 스킬 아이콘과 순서를 알 수 없어 통계를 받지 못한 것과 같이 보인다.
function viewResult(
  before: LoadedResult<SkillStats>,
  after: LoadedResult<SkillStats>,
  catalog: LoadedResult<SkillWindowCatalog | null>,
  jobGrowName: string
): LoadedResult<PatchView> {
  for (const result of [before, after, catalog]) {
    if (result.status === 'error') {
      return result
    }
  }

  if (before.status !== 'success' || after.status !== 'success' || catalog.status !== 'success') {
    return LOADING
  }

  const skillWindow = catalog.value !== null ? windowOf(catalog.value, jobGrowName) : null
  if (catalog.value === null || skillWindow === null) {
    return { status: 'error', message: SKILL_FAILED }
  }

  const board = skillPatchBoardOf(before.value, after.value, skillWindow)
  const samples = [
    { date: SKILL_PATCH_DATES.before, sampleSize: before.value.sampleSize },
    { date: SKILL_PATCH_DATES.after, sampleSize: after.value.sampleSize }
  ]

  return { status: 'success', value: { board, marks: catalog.value.marks, samples } }
}

function SkillName({
  name,
  icon
}: {
  name: string
  icon: SkillIconImage | null
}): React.JSX.Element {
  return (
    <span className="flex items-center gap-3">
      {icon !== null ? (
        <span className={SKILL_ICON}>
          <SkillSprite icon={icon} label={name} />
        </span>
      ) : (
        <span aria-hidden="true" className={EMPTY_ICON} />
      )}
      <span className="min-w-0 grow truncate">{name}</span>
    </span>
  )
}

function ShareBar({ share, fill }: { share: number; fill: string }): React.JSX.Element {
  return (
    <span className={RAIL}>
      <span
        data-chart-mark=""
        className="absolute top-0 left-0 block h-full w-(--bar-width) min-w-[2px]"
        style={{ '--bar-width': `${share}%` }}
      >
        <span className={`absolute inset-0 rounded-[3px] ${fill}`} />
      </span>
    </span>
  )
}

function LevelCell({ levels }: { levels: SkillPatchRow['levels'] }): React.JSX.Element {
  const { before, after } = levels
  if (before === null || after === null || before === after) {
    return <span className="text-fg-muted">{after ?? before}</span>
  }

  return (
    <>
      <span className="text-fg-muted">{before}</span> <span className="text-fg-subtle">→</span>{' '}
      {after}
    </>
  )
}

function SkillPatchTable({ rows }: { rows: readonly SkillPatchRow[] }): React.JSX.Element {
  return (
    <section aria-label="스킬 채택률" className="min-w-0">
      <h2 className={HEADING}>스킬 채택률</h2>
      <table className="table">
        <thead>
          <tr>
            <th scope="col" className="text-left">
              스킬
            </th>
            <th scope="col">
              <span className="sr-only">막대</span>
            </th>
            <th scope="col" className="w-[80px] text-right">
              패치 전
            </th>
            <th scope="col" className="w-[80px] text-right">
              패치 후
            </th>
            <th scope="col" className="w-[88px] text-right">
              증감
            </th>
            <th scope="col" className="w-[96px] text-right">
              레벨
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, icon, before, after, change, levels }) => (
            <tr key={name}>
              <th scope="row" className="text-left font-normal">
                <SkillName name={name} icon={icon} />
              </th>
              <td className="w-[200px]">
                <span className="flex flex-col gap-[3px]">
                  <ShareBar share={before} fill={TREND_BAR.flat} />
                  <ShareBar share={after} fill={TREND_BAR[change.trend]} />
                </span>
              </td>
              <td className="num text-right text-fg-muted">{formatShare(before)}</td>
              <td className="num text-right">{formatShare(after)}</td>
              <td className={`num text-right ${TREND_TEXT[change.trend]}`}>
                {`${TREND_SIGN[change.trend]}${formatPoints(change.points)}`}
              </td>
              <td className="num text-right">
                <LevelCell levels={levels} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function RateChange({
  mark,
  markClassName,
  rate
}: {
  mark: string
  markClassName: string
  rate: UpgradeRateChange
}): React.JSX.Element {
  const afterClassName = rate.trend === 'flat' ? '' : TREND_TEXT[rate.trend]

  return (
    <span className="flex shrink-0 items-center gap-1">
      <img src={mark} alt="" draggable={false} className={`${markClassName} shrink-0`} />
      <span className="flex items-center gap-[6px]">
        <span className="num text-fg-muted">{formatShare(rate.before)}</span>
        <span className="text-fg-subtle">→</span>
        <span className={`num ${afterClassName}`}>{formatShare(rate.after)}</span>
      </span>
    </span>
  )
}

function UpgradeSection({
  kind,
  heading,
  rows,
  marks
}: {
  kind: keyof SkillMarks
  heading: string
  rows: readonly SkillPatchUpgrade[]
  marks: SkillMarks
}): React.JSX.Element | null {
  if (rows.length === 0) {
    return null
  }

  return (
    <section aria-label={heading}>
      <h2 className={HEADING}>{heading}</h2>
      <ol className="m-0 list-none p-0">
        {rows.map(({ name, icon, rates }) => (
          <li
            key={name}
            className="box-border flex flex-col gap-[6px] border-b border-line px-4 py-2"
          >
            <SkillName name={name} icon={icon} />
            <span className="flex items-center gap-4 pl-[40px]">
              {([1, 2] as const).map((type) => (
                <RateChange
                  key={type}
                  mark={skillMarkOf(marks, kind, type)}
                  markClassName={MARK_SIZE[kind]}
                  rate={rates[type - 1]!}
                />
              ))}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function SampleNote({ samples }: { samples: PatchView['samples'] }): React.JSX.Element {
  const text = samples
    .map(({ date, sampleSize }) => `${date.slice(5)} 캐릭터 ${integer.format(sampleSize)}`)
    .join(', ')

  return <PageNote>{text}</PageNote>
}

function LoadingColumns(): React.JSX.Element {
  return (
    <div aria-busy="true" className="@container">
      <div aria-hidden="true" className={COLUMNS}>
        <div className="min-w-0">
          <section className="min-w-0">
            <h2 className={HEADING}>스킬 채택률</h2>
            <div className="p-4">
              <span className="skeleton h-[480px]" />
            </div>
          </section>
        </div>
        <div className="min-w-0">
          <section>
            <h2 className={HEADING}>스킬 개화</h2>
            <span className="skeleton h-[280px]" />
          </section>
        </div>
      </div>
    </div>
  )
}

function PatchBody({ result }: { result: LoadedResult<PatchView> }): React.JSX.Element {
  switch (result.status) {
    case 'loading':
      return <LoadingColumns />
    case 'error':
      return (
        <p role="alert" className="section state state-error">
          {SKILL_FAILED}
        </p>
      )
    case 'success': {
      const { board, marks, samples } = result.value
      switch (board.status) {
        case 'no-after':
          return <p className="section state">{NO_AFTER}</p>
        case 'few-samples':
          return <p className="section state">{FEW_SAMPLES}</p>
        case 'rates':
          return (
            <>
              <div className="@container">
                <div className={COLUMNS}>
                  <div className="min-w-0">
                    <SkillPatchTable rows={board.skills} />
                  </div>
                  <div className="min-w-0">
                    <UpgradeSection
                      kind="evolution"
                      heading="스킬 개화"
                      rows={board.evolutions}
                      marks={marks}
                    />
                    <UpgradeSection
                      kind="enhancement"
                      heading="스킬 강화"
                      rows={board.enhancements}
                      marks={marks}
                    />
                  </div>
                </div>
              </div>
              <SampleNote samples={samples} />
            </>
          )
      }
    }
  }
}

export function SkillPatchScreen({
  filter,
  onFilterChange
}: {
  filter: FameRankingFilter
  onFilterChange: (filter: FameRankingFilter) => void
}): React.JSX.Element {
  const grow = skillStatsGrowOf(filter)
  const before = useSkillStatsSnapshot(grow.statsJob, SKILL_PATCH_DATES.before)
  const after = useSkillStatsSnapshot(grow.statsJob, SKILL_PATCH_DATES.after)
  const catalog = useSkillWindowCatalog(grow.job.name)
  const result = viewResult(before, after, catalog, grow.grow.name)

  return (
    <div className="flex flex-col">
      <StatsTabs />
      <RankingFilterBox filter={grow.filter} onChange={onFilterChange} growRequired />
      <PatchBody result={result} />
    </div>
  )
}
