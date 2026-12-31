import { formatNumber } from '@dfragon/lib/number-format'
import {
  NO_PATCH_SKILL_VISIBILITY,
  type PatchSkillVisibility,
  patchHiddenSkillsOf
} from '@dfragon/lib/patch-skills'
import {
  AdventureIcon,
  ArrowUpRightIcon,
  Button,
  ChipGroup,
  type ChipGroupItem,
  RefreshIcon,
  Select,
  TextField,
  TextFieldInput,
  useDataTable
} from '@dfragon/ui'
import { type ChangeEvent, useState } from 'react'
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
import type { MaleCrusaderRole } from '#entities/character'
import {
  formatFewSamplesMessage,
  type FameRankingFilter,
  type ItemStats,
  type SetStats,
  type SkillStats,
  type SkillStatsJob,
  useArchivedItemSnapshot,
  useArchivedSetSnapshot,
  useArchivedSkillSnapshot
} from '#entities/ranking'
import { type FilterRow, RankingFilterBox } from '#widgets/ranking-filter'
import {
  SkillAdoptionHover,
  type SkillAdoptionSkill,
  type SkillAdoptionSource
} from '#widgets/skill-window'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import { EDGE_LABEL } from '#shared/ui/edge-label'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { SortableHeading } from '#shared/ui/SortableHeading'
import { StateMessage } from '#shared/ui/StateMessage'
import { equipmentPatchBoardOf } from './equipment-patch-board'
import { usePatchSkillVisibility } from './api/usePatchSkillVisibility'
import { EquipmentPatchBody, type EquipmentPatchView } from './EquipmentPatchView'
import {
  PATCH_COLUMNS,
  PATCH_HEADING,
  RateHeading,
  RateRow,
  SampleNote,
  ShareBar
} from './PatchParts'
import { formatChange, TREND_BAR, TREND_TEXT } from './patch-change'
import { type PatchSample, patchPeriodOf, patchSamplesOf } from './patch-samples'
import { formatShare } from './set-stats-bars'
import {
  SKILL_PATCH_DATES,
  type SkillPatchBoard,
  nextSkillPatchSort,
  type SkillPatchRow,
  type SkillPatchSort,
  type SkillPatchSortKey,
  type SkillPatchUpgrade,
  skillPatchBoardOf
} from './skill-patch-board'
import { skillStatsGrowOf } from './skill-stats-board'

const SKILL_FAILED = '스킬 통계를 받지 못했습니다.'
const NO_AFTER = '패치 후 통계가 아직 없습니다.'
const VIEW_LABEL = '보기'
const VIEW_ITEMS: readonly ChipGroupItem<PatchViewKind>[] = [
  { value: 'skill', label: '스킬' },
  { value: 'equipment', label: '장비' }
]
const BASE_LEVEL_LABEL = <strong className="font-semibold">기준 레벨</strong>
const SKILL_ICON = 'relative size-game-icon shrink-0 select-none'
const REQUIRED_LEVEL = `${EDGE_LABEL} num -top-1 -left-1`
const EMPTY_ICON = `${SKILL_ICON} box-border border border-line-strong bg-inset`
const SKILL_NAME = 'min-w-0 grow truncate'
// 아이콘이 없는 스킬은 이름으로만 알아볼 수 있어 모바일에서 말줄임 대신 줄바꿈한다.
const SKILL_NAME_WITHOUT_ICON = `${SKILL_NAME} max-sm:whitespace-normal`
const MARK_SIZE: Readonly<Record<keyof SkillMarks, string>> = {
  evolution: 'size-[17px]',
  enhancement: 'size-[18px]'
}
type PatchViewKind = 'skill' | 'equipment'

type PatchView = Readonly<{
  board: SkillPatchBoard
  marks: SkillMarks
  samples: readonly PatchSample[]
  period: string
  skillWindow: SkillWindow
  after: SkillStats
}>

type SkillHover = Readonly<{
  source: SkillAdoptionSource
  skills: ReadonlyMap<string, SkillAdoptionSkill>
}>

const LOADING = { status: 'loading' } as const

// 처음에는 습득 레벨이 높은 스킬부터 보인다(저장소 소유자 요청 2026-12-04).
const INITIAL_SKILL_PATCH_SORT: SkillPatchSort = { key: 'requiredLevel', direction: 'descending' }

function windowOf(catalog: SkillWindowCatalog, jobGrowName: string): SkillWindow | null {
  return skillWindowByPicks(catalog, { jobGrowName }, () => null)
}

// 스킬 창 데이터를 받지 못했거나 그 전직의 배치가 없으면 스킬 아이콘과 순서를 알 수 없어 통계를 받지 못한 것과 같이 보인다.
function viewResult(
  before: LoadedResult<SkillStats>,
  after: LoadedResult<SkillStats>,
  catalog: LoadedResult<SkillWindowCatalog | null>,
  visibility: LoadedResult<PatchSkillVisibility>,
  job: Readonly<{ jobId: string; jobGrowName: string }>
): LoadedResult<PatchView> {
  for (const result of [before, after, catalog]) {
    if (result.status === 'error') {
      return result
    }
  }

  if (
    before.status !== 'success' ||
    after.status !== 'success' ||
    catalog.status !== 'success' ||
    visibility.status === 'loading'
  ) {
    return LOADING
  }

  const skillWindow = catalog.value !== null ? windowOf(catalog.value, job.jobGrowName) : null
  if (catalog.value === null || skillWindow === null) {
    return { status: 'error', message: SKILL_FAILED }
  }

  // 노출 설정을 받지 못해도 표는 기본 숨김 기준으로 보인다.
  const chosen = visibility.status === 'success' ? visibility.value : NO_PATCH_SKILL_VISIBILITY
  const hidden = patchHiddenSkillsOf(job.jobId, chosen)
  const board = skillPatchBoardOf(before.value, after.value, skillWindow, hidden)
  const samples = patchSamplesOf(before.value, after.value)
  const period = patchPeriodOf(after.value)
  const marks = catalog.value.marks
  const value = { board, marks, samples, period, skillWindow, after: after.value }

  return { status: 'success', value }
}

function equipmentViewResult(
  results: readonly [
    LoadedResult<ItemStats>,
    LoadedResult<SetStats>,
    LoadedResult<ItemStats>,
    LoadedResult<SetStats>
  ]
): LoadedResult<EquipmentPatchView> {
  for (const result of results) {
    if (result.status === 'error') {
      return result
    }
  }

  const [beforeItems, beforeSets, afterItems, afterSets] = results

  if (
    beforeItems.status !== 'success' ||
    beforeSets.status !== 'success' ||
    afterItems.status !== 'success' ||
    afterSets.status !== 'success'
  ) {
    return LOADING
  }

  const before = { items: beforeItems.value, sets: beforeSets.value }
  const after = { items: afterItems.value, sets: afterSets.value }
  const board = equipmentPatchBoardOf(before, after)
  const samples = patchSamplesOf(before.sets, after.sets)

  return { status: 'success', value: { board, samples } }
}

// 장비 보기를 고르기 전에는 장비 통계를 받지 않는다.
function useEquipmentView(job: SkillStatsJob, enabled: boolean): LoadedResult<EquipmentPatchView> {
  const beforeItems = useArchivedItemSnapshot(job, SKILL_PATCH_DATES.before, enabled)
  const beforeSets = useArchivedSetSnapshot(job, SKILL_PATCH_DATES.before, enabled)
  const afterItems = useArchivedItemSnapshot(job, SKILL_PATCH_DATES.after, enabled)
  const afterSets = useArchivedSetSnapshot(job, SKILL_PATCH_DATES.after, enabled)

  return equipmentViewResult([beforeItems, beforeSets, afterItems, afterSets])
}

function SkillIcon({
  name,
  icon,
  requiredLevel,
  hover
}: {
  name: string
  icon: SkillIconImage
  requiredLevel: number | null
  hover: SkillHover
}): React.JSX.Element {
  const skill = hover.skills.get(name)
  const content = (
    <>
      <SkillSprite icon={icon} label={name} />
      {requiredLevel !== null && (
        <span className={REQUIRED_LEVEL}>{formatNumber(requiredLevel)}</span>
      )}
    </>
  )

  if (skill === undefined) {
    return <span className={SKILL_ICON}>{content}</span>
  }

  return (
    <SkillAdoptionHover
      skill={skill}
      source={hover.source}
      trigger={<span className={SKILL_ICON} />}
    >
      {content}
    </SkillAdoptionHover>
  )
}

function SkillName({
  name,
  icon,
  requiredLevel,
  hover
}: {
  name: string
  icon: SkillIconImage | null
  requiredLevel: number | null
  hover: SkillHover
}): React.JSX.Element {
  if (icon === null) {
    return (
      <span className="flex items-center gap-3">
        <span aria-hidden="true" className={EMPTY_ICON} />
        <span className={SKILL_NAME_WITHOUT_ICON}>{name}</span>
      </span>
    )
  }

  return (
    <span className="flex items-center gap-3">
      <SkillIcon name={name} icon={icon} requiredLevel={requiredLevel} hover={hover} />
      <span className={SKILL_NAME}>{name}</span>
    </span>
  )
}

function buildLevelOptions(
  rows: readonly SkillPatchRow[],
  selectedLevel: string
): { value: string; label: string }[] {
  const levels = new Set<number>()
  let hasMissing = false

  for (const row of rows) {
    if (row.requiredLevel === null) {
      hasMissing = true
    } else {
      levels.add(row.requiredLevel)
    }
  }

  const parsedSelected =
    selectedLevel === '' || selectedLevel === 'none' ? NaN : Number(selectedLevel)
  if (Number.isFinite(parsedSelected)) {
    levels.add(parsedSelected)
  }

  const options = [
    { value: '', label: '전체 레벨' },
    ...[...levels]
      .toSorted((left, right) => left - right)
      .map((level) => {
        const value = String(level)
        const label = `${formatNumber(level)}Lv`

        return { value, label }
      })
  ]

  if (hasMissing || selectedLevel === 'none') {
    options.push({ value: 'none', label: '정보 없음' })
  }

  return options
}

function SkillPatchTable({
  rows,
  period,
  hover
}: {
  rows: readonly SkillPatchRow[]
  period: string
  hover: SkillHover
}): React.JSX.Element {
  const [sort, setSort] = useState<SkillPatchSort | null>(INITIAL_SKILL_PATCH_SORT)
  const desc = sort?.direction === 'descending'

  function heading(label: string, key: SkillPatchSortKey, className: string): React.JSX.Element {
    function handleSort(): void {
      setSort((current) => nextSkillPatchSort(current, key))
    }

    return (
      <SortableHeading
        label={label}
        direction={sort?.direction ?? 'descending'}
        sorted={sort?.key === key}
        onSort={handleSort}
        className={className}
      />
    )
  }

  const levelHeading = heading('스킬 레벨', 'requiredLevel', 'text-left')
  const beforeHeading = heading('패치 전', 'before', 'w-[80px] text-right')
  const afterHeading = heading('패치 후', 'after', 'w-[80px] text-right')
  const changeHeading = heading('증감', 'change', 'w-[88px] text-right')
  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.name,
    sort: sort !== null ? { id: sort.key, desc } : undefined,
    globalFilterFn: (row, query) => {
      const trimmed = query.trim().toLowerCase()

      return row.name.toLowerCase().includes(trimmed)
    },
    columns: [
      {
        id: 'requiredLevel',
        header: levelHeading,
        sortValue: ({ requiredLevel }) => requiredLevel,
        filterFn: (row, value) => {
          if (value === 'none') {
            return row.requiredLevel === null
          }

          return row.requiredLevel !== null && String(row.requiredLevel) === String(value)
        },
        cell: ({ name, icon, requiredLevel }) => (
          <th scope="row" className="text-left font-normal">
            <SkillName name={name} icon={icon} requiredLevel={requiredLevel} hover={hover} />
          </th>
        )
      },
      {
        id: 'share',
        header: (
          <th scope="col" className="max-sm:hidden">
            <span className="sr-only">막대</span>
          </th>
        ),
        cell: ({ before, after, change }) => (
          <td className="w-[200px] max-sm:hidden">
            <span className="flex flex-col gap-[3px]">
              <ShareBar share={before} fill={TREND_BAR.flat} />
              <ShareBar share={after} fill={TREND_BAR[change.trend]} />
            </span>
          </td>
        )
      },
      {
        id: 'before',
        header: beforeHeading,
        sortValue: ({ before }) => before,
        cell: ({ before }) => (
          <td className="num text-right text-fg-muted">{formatShare(before)}</td>
        )
      },
      {
        id: 'after',
        header: afterHeading,
        sortValue: ({ after }) => after,
        cell: ({ after }) => <td className="num text-right">{formatShare(after)}</td>
      },
      {
        id: 'change',
        header: changeHeading,
        sortValue: ({ change }) => change.points,
        cell: ({ change }) => (
          <td className={`num text-right ${TREND_TEXT[change.trend]}`}>{formatChange(change)}</td>
        )
      }
    ]
  })

  const selectedLevel = String(table.getColumn('requiredLevel')?.filterValue ?? '')
  const levelOptions = buildLevelOptions(rows, selectedLevel)
  const isInitialSort =
    sort?.key === INITIAL_SKILL_PATCH_SORT.key &&
    sort.direction === INITIAL_SKILL_PATCH_SORT.direction

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>): void {
    table.setGlobalFilter(event.currentTarget.value)
  }

  function handleLevelChange(next: string | null): void {
    table.setColumnFilter('requiredLevel', next ?? '')
  }

  function handleReset(): void {
    table.clearFilters()
    setSort(INITIAL_SKILL_PATCH_SORT)
  }

  return (
    <section aria-label="스킬 채택률" className="min-w-0">
      <div className={PATCH_HEADING}>
        <h2>스킬 채택률</h2>
        <span className="flex flex-col py-1 text-xs font-normal text-fg-subtle">
          <span>{BASE_LEVEL_LABEL} = 최대 스킬 레벨 / 2 (올림)</span>
          <span>채택률 = "{BASE_LEVEL_LABEL}" 이상 찍은 캐릭터 / 표본 캐릭터</span>
        </span>
        <span className="section-title-actions num text-xs font-normal text-fg-subtle">
          {period}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 md:px-3">
        <div className="w-[200px] max-w-full max-sm:w-full">
          <TextField size="sm">
            <TextFieldInput
              type="search"
              placeholder="스킬 검색"
              aria-label="스킬 검색"
              value={table.globalFilter}
              onChange={handleSearchChange}
            />
          </TextField>
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[116px]">
              <Select.Root
                items={levelOptions}
                value={selectedLevel}
                onValueChange={handleLevelChange}
              >
                <Select.Trigger
                  size="sm"
                  aria-label="습득 레벨"
                  data-filter-active={selectedLevel !== ''}
                >
                  <Select.Value />
                </Select.Trigger>
                <Select.Popup aria-label="습득 레벨">
                  {levelOptions.map((item) => (
                    <Select.Item key={item.value} value={item.value}>
                      <Select.ItemText>{item.label}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
            </div>
            {table.hasActiveFilters && (
              <span className="num text-xs text-fg-subtle" aria-live="polite">
                {formatNumber(table.filteredRowCount)} / {formatNumber(table.totalRowCount)}
              </span>
            )}
          </div>
          {(table.hasActiveFilters || !isInitialSort) && (
            <Button size="sm" variant="ghost" onClick={handleReset}>
              <RefreshIcon aria-hidden="true" className="size-icon-sm" /> 초기화
            </Button>
          )}
        </div>
      </div>
      <table className="table max-sm:table-fixed">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.length === 0 ? (
            <tr>
              <td colSpan={table.visibleColumns.length} style={{ overflow: 'visible', padding: 0 }}>
                <div className="whitespace-normal">
                  <StateMessage kind="empty">조건에 맞는 스킬이 없습니다.</StateMessage>
                </div>
              </td>
            </tr>
          ) : (
            table.rows.map((row) => <tr key={row.id}>{row.cells}</tr>)
          )}
        </tbody>
      </table>
    </section>
  )
}

function UpgradeLabel({
  mark,
  markClassName,
  branchName
}: {
  mark: string
  markClassName: string
  branchName: string | null
}): React.JSX.Element {
  return (
    <>
      <img src={mark} alt="" draggable={false} className={`${markClassName} shrink-0`} />
      {branchName !== null && <span className="truncate text-fg-muted">{branchName}</span>}
    </>
  )
}

function UpgradeSection({
  kind,
  heading,
  rows,
  marks,
  hover
}: {
  kind: keyof SkillMarks
  heading: string
  rows: readonly SkillPatchUpgrade[]
  marks: SkillMarks
  hover: SkillHover
}): React.JSX.Element | null {
  if (rows.length === 0) {
    return null
  }

  return (
    <section aria-label={heading}>
      <RateHeading heading={heading} />
      <ol className="m-0 list-none p-0">
        {rows.map(({ name, icon, requiredLevel, rates, branchNames }) => (
          <li key={name} className="box-border flex flex-col gap-2 border-b border-line px-4 py-2">
            <SkillName name={name} icon={icon} requiredLevel={requiredLevel} hover={hover} />
            <span className="flex flex-col gap-2">
              {([1, 2] as const).map((type) => (
                <RateRow
                  key={type}
                  className="pl-[40px] max-sm:pl-0"
                  label={
                    <UpgradeLabel
                      mark={skillMarkOf(marks, kind, type)}
                      markClassName={MARK_SIZE[kind]}
                      branchName={branchNames?.[type - 1] ?? null}
                    />
                  }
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

function LoadingColumns(): React.JSX.Element {
  return (
    <div aria-busy="true" className="@container">
      <div aria-hidden="true" className={PATCH_COLUMNS}>
        <div className="min-w-0">
          <section className="min-w-0">
            <h2 className={PATCH_HEADING}>스킬 채택률</h2>
            <div className="p-4">
              <span className="skeleton h-[480px]" />
            </div>
          </section>
        </div>
        <div className="min-w-0">
          <section>
            <h2 className={PATCH_HEADING}>스킬 개화</h2>
            <span className="skeleton h-[280px]" />
          </section>
        </div>
      </div>
    </div>
  )
}

function hoverOf(
  { skillWindow, after, marks }: PatchView,
  role: MaleCrusaderRole | null,
  now: number
): SkillHover {
  const source = { stats: after, role, marks, now, pointsOwnLevel: false }
  const skills = new Map(skillWindow.icons.map((skill) => [skill.name, skill]))

  return { source, skills }
}

function PatchBody({
  tableKey,
  result,
  role,
  now
}: {
  tableKey: string
  result: LoadedResult<PatchView>
  role: MaleCrusaderRole | null
  now: number
}): React.JSX.Element {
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
      const { board, marks, samples, period } = result.value
      switch (board.status) {
        case 'no-after':
          return <p className="section state">{NO_AFTER}</p>
        case 'few-samples':
          return <p className="section state">{formatFewSamplesMessage()}</p>
        case 'rates': {
          const hover = hoverOf(result.value, role, now)

          return (
            <>
              <div className="@container">
                <div className={PATCH_COLUMNS}>
                  <div className="min-w-0">
                    <SkillPatchTable
                      key={tableKey}
                      rows={board.skills}
                      period={period}
                      hover={hover}
                    />
                  </div>
                  <div className="min-w-0">
                    <UpgradeSection
                      kind="evolution"
                      heading="스킬 개화"
                      rows={board.evolutions}
                      marks={marks}
                      hover={hover}
                    />
                    <UpgradeSection
                      kind="enhancement"
                      heading="스킬 강화"
                      rows={board.enhancements}
                      marks={marks}
                      hover={hover}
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
}

function SkillCompareBanner(): React.JSX.Element {
  return (
    <a
      href="/skill-code"
      target="_blank"
      rel="noopener"
      className="focus-ring-inset box-border flex min-h-control-md items-center justify-between gap-2 rounded-t-panel border-b border-line bg-inset px-4 text-sm text-fg no-underline hover:bg-control-hover max-sm:min-h-[44px] max-sm:px-3 max-sm:text-xs"
    >
      <span className="flex items-center gap-2">
        <AdventureIcon
          aria-hidden="true"
          className="size-icon-sm shrink-0 text-signal max-sm:hidden"
        />
        <span className="break-keep">내 캐릭터와 랭커의 스킬 트리가 궁금하다면?</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-signal">
        스킬 비교 <ArrowUpRightIcon className="size-icon-sm" />
        <span className="sr-only"> (새 탭)</span>
      </span>
    </a>
  )
}

export function SkillPatchScreen({
  filter,
  onFilterChange
}: {
  filter: FameRankingFilter
  onFilterChange: (filter: FameRankingFilter) => void
}): React.JSX.Element {
  const grow = skillStatsGrowOf(filter)
  const before = useArchivedSkillSnapshot(grow.statsJob, SKILL_PATCH_DATES.before)
  const after = useArchivedSkillSnapshot(grow.statsJob, SKILL_PATCH_DATES.after)
  const catalog = useSkillWindowCatalog(grow.job.name)
  const visibility = usePatchSkillVisibility(grow.statsJob)
  const result = viewResult(before, after, catalog, visibility, {
    jobId: grow.statsJob.jobId,
    jobGrowName: grow.grow.name
  })
  const [view, setView] = useState<PatchViewKind>('skill')
  const [now] = useState(Date.now)
  const equipment = useEquipmentView(grow.statsJob, view === 'equipment')
  const rows: readonly FilterRow[] = [
    {
      label: VIEW_LABEL,
      content: (
        <SegmentedChips>
          <ChipGroup
            aria-label={VIEW_LABEL}
            items={VIEW_ITEMS}
            value={view}
            onValueChange={setView}
          />
        </SegmentedChips>
      )
    }
  ]

  return (
    <div className="flex flex-col">
      <SkillCompareBanner />
      <RankingFilterBox filter={grow.filter} onChange={onFilterChange} rows={rows} growRequired />
      {view === 'skill' ? (
        <PatchBody
          tableKey={`${grow.statsJob.jobId}:${grow.statsJob.jobGrowId}:${grow.statsJob.role ?? 'all'}`}
          result={result}
          role={grow.statsJob.role}
          now={now}
        />
      ) : (
        <EquipmentPatchBody result={equipment} />
      )}
    </div>
  )
}
