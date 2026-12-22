import { Button, ImageChipGroup, type ImageChipGroupItem } from '@dfragon/ui'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { RANKING_JOBS, type RankingGrow, type RankingJob } from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'
import { growSprite, jobSprite, roleBadgeSprite } from '#widgets/ranking-filter/lib/job-sprites'
import { growFilter, growLabel } from '#widgets/ranking-filter/lib/ranking-jobs'
import { hasRankingFilter } from '#widgets/ranking-filter/model/ranking-search'

// 600px 미만에서는 칩, 선택 상자, 버튼, 입력칸을 24px 높이와 12px 글자로 줄인다.
const FILTER_BOX =
  'section flex flex-col gap-3 px-4 [&_*]:font-normal max-sm:[&_:is(.chip,.select,.btn,.field-box)]:h-6 max-sm:[&_:is(.chip,.select,.btn)]:px-2 max-sm:[&_:is(.chip,.select,.btn,.field-input)]:text-xs md:px-3'
// 600px 미만에서는 라벨을 고르는 줄 위에 작은 글자로 둔다.
const FILTER_ROW = 'flex items-start gap-4 max-sm:flex-col max-sm:gap-1'
const FILTER_LABEL = 'label m-0 flex h-8 w-16 shrink-0 items-center max-sm:h-auto max-sm:w-auto'
// 900px 미만에서는 칩을 한 줄로 두고 가로로 넘긴다. 넘기는 상자가 고른 칩의 바깥선을 자르지 않도록 위아래 여백을 두고,
// 600px 미만에서는 줄이 구획 양끝까지 이어지도록 좌우 여백만큼 넓힌다.
const IMAGE_CHIP_FIELD =
  'min-w-0 flex-1 max-md:[&_.image-chip-group]:flex-nowrap max-md:[&_.image-chip-group]:overflow-x-auto max-md:[&_.image-chip-group]:[scrollbar-width:none] max-md:[&_.image-chip-group]:-my-1 max-md:[&_.image-chip-group]:py-1 max-md:[&_.image-chip-group]:px-1 max-md:[&_.image-chip-group]:snap-x max-md:[&_.image-chip-group]:snap-mandatory max-md:[&_.image-chip-group]:scroll-px-1 max-md:[&_.image-chip]:snap-start max-sm:-mx-4 max-sm:self-stretch max-sm:[&_.image-chip-group]:px-4 max-sm:[&_.image-chip-group]:scroll-px-4'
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

export type FilterRow = Readonly<{ label: string; content: ReactNode }>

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
  growRequired?: boolean
  allJobs?: boolean
}): React.JSX.Element {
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
    <div className={FILTER_BOX}>
      <div className={FILTER_ROW}>
        <h2 id={jobLabelId} className={FILTER_LABEL}>
          직업
        </h2>
        <ImageChoiceField
          labelId={jobLabelId}
          items={allJobs ? JOB_ITEMS : JOB_CHOICES}
          value={job?.jobId ?? ALL}
          onValueChange={selectJob}
        />
      </div>
      {job === undefined && <GrowRowPlaceholder />}
      {job !== undefined && (
        <div className={FILTER_ROW}>
          <h2 id={growLabelId} className={FILTER_LABEL}>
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
      {rows.map((row) => (
        <LabeledRow key={row.label} row={row} />
      ))}
      {(onConfirm !== undefined || onReset !== undefined) && (
        <div className="flex justify-end gap-2">
          {onConfirm !== undefined && (
            <Button variant="primary" size="sm" disabled={confirmDisabled} onClick={onConfirm}>
              확인
            </Button>
          )}
          {onReset !== undefined && (
            <Button variant="secondary" size="sm" disabled={resetDisabled} onClick={onReset}>
              초기화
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
function GrowRowPlaceholder(): React.JSX.Element {
  return (
    <div aria-hidden className="invisible">
      <span className="image-chip box-border" />
    </div>
  )
}

function LabeledRow({ row: { label, content } }: { row: FilterRow }): React.JSX.Element {
  const labelId = useId()

  return (
    <div role="group" aria-labelledby={labelId} className={FILTER_ROW}>
      <h2 id={labelId} className={FILTER_LABEL}>
        {label}
      </h2>
      {content}
    </div>
  )
}
