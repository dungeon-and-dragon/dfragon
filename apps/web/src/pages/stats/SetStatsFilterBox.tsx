import { formatNumber } from '@dfragon/lib/number-format'
import { SET_SAMPLE_MIN_FAME, SET_SAMPLE_TOP_COUNT, type SetSample } from '@dfragon/lib'
import { ChipGroup, type ChipGroupItem } from '@dfragon/ui'
import { DEFAULT_SET_SAMPLE, type FameRankingFilter, type SetStatsFilter } from '#entities/ranking'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { type FilterRow, RankingFilterBox } from '#widgets/ranking-filter'

const SAMPLE_LABEL = '표본'
const topCount = formatNumber(SET_SAMPLE_TOP_COUNT)
const minFame = formatNumber(SET_SAMPLE_MIN_FAME)
const SAMPLE_NAMES: Record<SetSample, string> = {
  top: `상위 ${topCount}명`,
  fame: `명성 ${minFame} 이상`,
  all: '전체'
}
const SAMPLE_ORDER: readonly SetSample[] = ['top', 'fame', 'all']
const SAMPLE_ITEMS: readonly ChipGroupItem<SetSample>[] = SAMPLE_ORDER.map((sample) => ({
  value: sample,
  label: SAMPLE_NAMES[sample]
}))

function searchSampleOf(sample: SetSample | undefined): SetSample | undefined {
  if (sample === DEFAULT_SET_SAMPLE) {
    return undefined
  }

  return sample
}

export function SetStatsFilterBox({
  filter,
  onFilterChange,
  growRequired = false
}: {
  filter: SetStatsFilter
  onFilterChange: (filter: SetStatsFilter) => void
  growRequired?: boolean
}): React.JSX.Element {
  // 직업, 전직을 바꿔도 고른 표본은 그대로 둔다.
  function changeJob({ jobId, jobGrowId, role }: FameRankingFilter): void {
    const sample = searchSampleOf(filter.sample)

    onFilterChange({ jobId, jobGrowId, role, sample })
  }

  function changeSample(sample: SetSample): void {
    const selected = searchSampleOf(sample)

    onFilterChange({ ...filter, sample: selected })
  }

  const rows: readonly FilterRow[] = [
    {
      label: SAMPLE_LABEL,
      content: (
        <SegmentedChips>
          <ChipGroup
            aria-label={SAMPLE_LABEL}
            items={SAMPLE_ITEMS}
            value={filter.sample ?? DEFAULT_SET_SAMPLE}
            onValueChange={changeSample}
          />
        </SegmentedChips>
      )
    }
  ]

  return (
    <RankingFilterBox
      filter={filter}
      onChange={changeJob}
      rows={rows}
      growRequired={growRequired}
    />
  )
}
