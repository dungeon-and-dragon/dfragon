import { Button, ImageChipGroup, type ImageChipGroupItem } from '@dfragon/ui'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { RANKING_JOBS, type RankingGrow, type RankingJob } from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'
import { growSprite, jobSprite, roleBadgeSprite } from '#widgets/ranking-filter/lib/job-sprites'
import { growFilter, growLabel } from '#widgets/ranking-filter/lib/ranking-jobs'
import { hasRankingFilter } from '#widgets/ranking-filter/model/ranking-search'

const FILTER_BOX =
  'section flex flex-col gap-3 px-4 max-sm:[&_.chip]:h-6 max-sm:[&_.chip]:px-2 max-sm:[&_.chip]:text-xs md:px-3'
const SEARCH_BOX =
  'flex flex-col gap-3 min-[600px]:max-sm:-mx-1 [&_.label]:font-semibold [&_.label]:text-fg-muted'
const DIVIDER = 'mt-1 border-t border-line pt-4'
const FILTER_ROW = 'flex items-start gap-4'
const DEFAULT_ROW = `${FILTER_ROW} max-sm:flex-col max-sm:gap-1 max-sm:[&_.job-strip]:-mx-4 max-sm:[&_.image-chip-group]:px-4 max-sm:[&_.image-chip-group]:scroll-px-4 max-sm:[&>.label]:h-auto max-sm:[&>.label]:w-auto`
const SEARCH_ROW = `${FILTER_ROW} max-[600px]:flex-col max-[600px]:gap-1 max-[600px]:[&_.job-strip]:-mx-4 max-[600px]:[&_.job-strip_.image-chip-group]:px-4 max-[600px]:[&_.job-strip_.image-chip-group]:scroll-px-4`
const FILTER_LABEL = 'label m-0 flex h-8 w-16 shrink-0 items-center'
const SEARCH_LABEL = `${FILTER_LABEL} max-[600px]:h-auto max-[600px]:w-auto`
const SEARCH_SR_LABEL = `${FILTER_LABEL} max-[600px]:sr-only`
const SEARCH_GROW_SPACING = 'max-[600px]:-mt-1'
// 900px 미만에서는 칩을 한 줄로 두고 가로로 넘긴다. 넘기는 상자가 고른 칩의 바깥선을 자르지 않도록 위아래 여백을 두고,
// 600px 미만에서는 줄이 구획 양끝까지 이어지도록 좌우 여백만큼 넓힌다.
const IMAGE_CHIP_FIELD =
  'job-strip min-w-0 flex-1 max-md:[&_.image-chip-group]:flex-nowrap max-md:[&_.image-chip-group]:overflow-x-auto max-md:[&_.image-chip-group]:[scrollbar-width:none] max-md:[&_.image-chip-group]:-my-1 max-md:[&_.image-chip-group]:py-1 max-md:[&_.image-chip-group]:px-1 max-md:[&_.image-chip-group]:snap-x max-md:[&_.image-chip-group]:snap-mandatory max-md:[&_.image-chip-group]:scroll-px-1 max-md:[&_.image-chip]:snap-start max-sm:self-stretch'
// 칩 묶음의 값은 문자열이라 직업은 jobId, 전직은 jobGrowId와 역할을 이은 키로 고른다.
const ALL = 'all'

const JOB_CHOICES: readonly ImageChipGroupItem<string>[] = RANKING_JOBS.map((job) => {
  const image = jobSprite(job)

  return { value: job.jobId, label: job.name, image }
})
const JOB_ITEMS: readonly ImageChipGroupItem<string>[] = [
  { value: ALL, label: '직업 전체' },
  ...JOB_CHOICES
]

function growKey({ jobGrowId, role }: Pick<RankingGrow, 'jobGrowId' | 'role'>): string {
  return `${jobGrowId}/${role ?? ''}`
}

// 전직이 하나뿐인 직업은 전직 전체가 그 전직과 같으므로, 전직 전체 칩 없이 그 전직을 고른 채로 둔다.
function onlyGrowOf(job: RankingJob | undefined): RankingGrow | undefined {
  if (job === undefined || job.grows.length !== 1) {
    return undefined
  }

  return job.grows[0]
}

function growItems(
  job: RankingJob | undefined,
  growRequired: boolean
): ImageChipGroupItem<string>[] {
  const grows =
    job?.grows.map((grow) => {
      const value = growKey(grow)
      const label = growLabel(grow)
      const image = growSprite(job, grow)
      const badge = grow.role !== undefined ? roleBadgeSprite(grow.role) : undefined

      return { value, label, image, badge }
    }) ?? []

  if (growRequired || onlyGrowOf(job) !== undefined) {
    return grows
  }

  return [{ value: ALL, label: '전직 전체' }, ...grows]
}

function growValueOf(filter: FameRankingFilter, job: RankingJob | undefined): string {
  if (filter.jobGrowId !== undefined) {
    return growKey({ jobGrowId: filter.jobGrowId, role: filter.role })
  }

  const onlyGrow = onlyGrowOf(job)
  if (onlyGrow !== undefined) {
    return growKey(onlyGrow)
  }

  return ALL
}

function jobFilterOf(jobId: string, growRequired: boolean): FameRankingFilter {
  const job = RANKING_JOBS.find((candidate) => candidate.jobId === jobId)

  if (job === undefined) {
    return {}
  }

  const [firstGrow] = job.grows
  if (growRequired && firstGrow !== undefined) {
    return growFilter(job, firstGrow)
  }

  const onlyGrow = onlyGrowOf(job)
  if (onlyGrow !== undefined) {
    return growFilter(job, onlyGrow)
  }

  return { jobId }
}

export type FilterRow = Readonly<{
  label: string
  content: ReactNode
  hideLabelOnMobile?: boolean
}>

function narrowingOf({
  equipmentSetId,
  oathSetId,
  oathSetOption,
  itemIds,
  sort,
  fameFrom,
  fameTo,
  scoreFrom,
  scoreTo
}: FameRankingFilter): FameRankingFilter {
  return {
    equipmentSetId,
    oathSetId,
    oathSetOption,
    itemIds,
    sort,
    fameFrom,
    fameTo,
    scoreFrom,
    scoreTo
  }
}

// 직업, 전직을 바꿔도 세트, 아이템, 검색 기준과 범위는 그대로 두고 그 전직의 개화 선택만 버린다.
export function RankingFilterBox({
  filter,
  onChange,
  onReset,
  resetDisabled = !hasRankingFilter(filter),
  onConfirm,
  confirmDisabled = false,
  rows = [],
  criterionRow,
  growRequired = false,
  allJobs = !growRequired
}: {
  filter: FameRankingFilter
  onChange: (filter: FameRankingFilter) => void
  onReset?: () => void
  resetDisabled?: boolean
  onConfirm?: () => void
  confirmDisabled?: boolean
  rows?: readonly FilterRow[]
  criterionRow?: FilterRow
  growRequired?: boolean
  allJobs?: boolean
}): React.JSX.Element {
  const grouped = criterionRow !== undefined
  const box = grouped ? SEARCH_BOX : `${FILTER_BOX} [&_*]:font-normal`
  const rowClass = grouped ? SEARCH_ROW : DEFAULT_ROW
  const choiceLabelClass = grouped ? SEARCH_SR_LABEL : FILTER_LABEL
  const rowLabelClass = grouped ? SEARCH_LABEL : FILTER_LABEL
  const growSpacing = grouped ? SEARCH_GROW_SPACING : ''
  const sets = narrowingOf(filter)
  const jobLabelId = useId()
  const growLabelId = useId()
  const job = RANKING_JOBS.find(({ jobId }) => jobId === filter.jobId)
  const growValue = growValueOf(filter, job)

  function selectJob(jobId: string): void {
    const jobFilter = jobFilterOf(jobId, growRequired)

    onChange({ ...sets, ...jobFilter })
  }

  function selectGrow(key: string): void {
    const chosen = job?.grows.find((candidate) => growKey(candidate) === key)
    const next =
      job !== undefined && chosen !== undefined ? growFilter(job, chosen) : { jobId: filter.jobId }

    onChange({ ...sets, ...next })
  }

  return (
    <div className={box}>
      <div className={rowClass}>
        <h2 id={jobLabelId} className={choiceLabelClass}>
          직업
        </h2>
        <ImageChoiceField
          labelId={jobLabelId}
          items={allJobs ? JOB_ITEMS : JOB_CHOICES}
          value={job?.jobId ?? ALL}
          onValueChange={selectJob}
        />
      </div>
      {job === undefined && <GrowRowPlaceholder spacingClass={growSpacing} />}
      {job !== undefined && (
        <div className={`${rowClass} ${growSpacing}`}>
          <h2 id={growLabelId} className={choiceLabelClass}>
            전직
          </h2>
          {/* 직업마다 전직 줄을 새로 그려, 앞 직업에서 넘긴 위치가 남지 않게 한다. */}
          <ImageChoiceField
            key={job.jobId}
            labelId={growLabelId}
            items={growItems(job, growRequired)}
            value={growValue}
            onValueChange={selectGrow}
          />
        </div>
      )}
      {rows.map((row, index) => (
        <LabeledRow
          key={row.label}
          row={row}
          rowClass={rowClass}
          labelClass={grouped && row.hideLabelOnMobile ? SEARCH_SR_LABEL : rowLabelClass}
          divided={grouped && index === 0}
        />
      ))}
      {criterionRow !== undefined && (
        <LabeledRow row={criterionRow} rowClass={rowClass} labelClass={SEARCH_SR_LABEL} divided />
      )}
      {(onConfirm !== undefined || onReset !== undefined) && (
        <div className={`flex justify-end gap-2 ${grouped ? DIVIDER : ''}`}>
          {onReset !== undefined && (
            <Button variant="ghost" size="sm" disabled={resetDisabled} onClick={onReset}>
              초기화
            </Button>
          )}
          {onConfirm !== undefined && (
            <Button variant="primary" size="sm" disabled={confirmDisabled} onClick={onConfirm}>
              확인
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

// 그림 칩에는 전체 칩을 두지 않고, 고른 칩을 다시 눌러 풀면 전체를 고른 것으로 본다.
function ImageChoiceField({
  labelId,
  items,
  value,
  onValueChange
}: {
  labelId: string
  items: readonly ImageChipGroupItem<string>[]
  value: string
  onValueChange: (value: string) => void
}): React.JSX.Element {
  const hasAll = items.some((item) => item.value === ALL)
  const fieldRef = useRef<HTMLDivElement>(null)

  const chips = items.filter((item) => item.value !== ALL)
  const pressedIndex = chips.findIndex((item) => item.value === value)

  // 주소로 들어오거나 직업을 바꿔 고른 칩이 한 줄 밖에 있으면 가운데로 넘긴다. 창을 함께 움직이지 않도록 scrollIntoView 대신 줄만 넘긴다.
  useEffect(() => {
    const group = fieldRef.current?.querySelector<HTMLElement>('.image-chip-group')
    const pressed = group?.children[pressedIndex]

    if (group == null || pressed === undefined) {
      return
    }

    const chip = pressed.getBoundingClientRect()
    const strip = group.getBoundingClientRect()

    if (chip.left < strip.left || chip.right > strip.right) {
      group.scrollLeft += chip.left - strip.left - (strip.width - chip.width) / 2
    }
  }, [pressedIndex])

  function changeChip(next: string | null): void {
    onValueChange(next ?? ALL)
  }

  return (
    <div ref={fieldRef} className={IMAGE_CHIP_FIELD}>
      <ImageChipGroup
        aria-labelledby={labelId}
        items={chips}
        value={value === ALL ? null : value}
        onValueChange={changeChip}
        deselectable={hasAll}
      />
    </div>
  )
}

// 직업을 고를 때 전직 줄이 생기며 아래 내용이 밀리지 않도록 칩 한 줄 높이를 미리 비워 둔다.
function GrowRowPlaceholder({ spacingClass }: { spacingClass: string }): React.JSX.Element {
  return (
    <div aria-hidden className={`invisible ${spacingClass}`}>
      <span className="image-chip box-border" />
    </div>
  )
}

function LabeledRow({
  row: { label, content },
  rowClass,
  labelClass,
  divided = false
}: {
  row: FilterRow
  rowClass: string
  labelClass: string
  divided?: boolean
}): React.JSX.Element {
  const labelId = useId()

  return (
    <div role="group" aria-labelledby={labelId} className={`${rowClass} ${divided ? DIVIDER : ''}`}>
      <h2 id={labelId} className={labelClass}>
        {label}
      </h2>
      {content}
    </div>
  )
}
