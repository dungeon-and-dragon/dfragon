import { useEffect } from 'react'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import {
  type FameRankingFilter,
  type ItemStats,
  type SetStats,
  useFilterVisibility,
  useItemStats,
  useSetStats
} from '#entities/ranking'
import { type OathCatalog, useOathCatalog } from '#entities/catalog'
import type { SortedColumn } from '#widgets/character-table'
import {
  hasRankingFilter,
  hasSearchCondition,
  itemIdsInStats,
  rankingSearchOf,
  setFilterLabel
} from '#widgets/ranking-filter'
import { FameRankingList } from './FameRankingList'
import { RankingSearchForm } from './RankingSearchForm'
import { criterionFilterOf, scoreSortOf } from './search-range'

// 세트 셀렉트 목록은 전체 직업 세트 통계에서 읽어, 직업을 바꿔도 같은 목록을 쓴다.
const ALL_JOBS = {}
const MALE_SLAYER_JOB_ID = '41f1cdc2ff58bb5fdc287be0db2a8df3'
const DEFAULT_SEARCH_FILTER: FameRankingFilter = { jobId: MALE_SLAYER_JOB_ID }

function loadedValue<Value>(result: LoadedResult<Value>): Value | null {
  if (result.status !== 'success') {
    return null
  }

  return result.value
}

export function RankingsScreen({
  filter,
  onFilterChange
}: {
  filter: FameRankingFilter
  onFilterChange: (filter: FameRankingFilter) => void
}): React.JSX.Element {
  const stats: SetStats | null = loadedValue(useSetStats(ALL_JOBS))
  const catalog: OathCatalog | null = loadedValue(useOathCatalog())
  const isChoicePublic = useFilterVisibility()
  const setLabel = setFilterLabel(stats, catalog, filter)
  const searchKey = JSON.stringify(rankingSearchOf(filter))
  const formFilter = hasRankingFilter(filter) ? filter : DEFAULT_SEARCH_FILTER
  const { jobId, jobGrowId, role, itemIds = [] } = formFilter
  const itemStats: ItemStats | null = loadedValue(useItemStats({ jobId, jobGrowId, role }))
  const keptItemIds = itemStats !== null ? itemIdsInStats(itemStats, itemIds) : itemIds
  const dropsItems = keptItemIds.length !== itemIds.length
  const searched = hasSearchCondition(filter)

  // 검색한 전직의 아이템 통계에 없는 itemId(그 전직이 끼지 않는 무기)가 주소에 있으면 지워 다시 검색한다.
  useEffect(() => {
    if (dropsItems) {
      onFilterChange({ ...filter, itemIds: keptItemIds })
    }
  }, [dropsItems, filter, keptItemIds, onFilterChange])

  function resetSearch(): void {
    onFilterChange({})
  }

  // 이미 그 기준이면 넣어 둔 범위를 지우지 않게 그대로 둔다.
  // 범위만으로 검색한 목록은 기준을 바꾸면 범위가 지워져 조건이 남지 않으므로, 목록을 치우지 않게 그대로 둔다.
  function sortByColumn(column: SortedColumn): void {
    const next = column === 'score' ? (filter.sort ?? scoreSortOf(filter)) : undefined
    const criterionFilter = criterionFilterOf(next, {})
    const sorted = { ...filter, ...criterionFilter }

    if (next !== filter.sort && hasSearchCondition(sorted)) {
      onFilterChange(sorted)
    }
  }

  return (
    <div className="site-panels">
      <div className="site-panel site-search-panel">
        {/* 검색한 조건이 바뀌면(뒤로 가기, 헤더 정렬 포함) 고르던 조건을 그 검색으로 다시 맞춘다. */}
        <RankingSearchForm
          key={searchKey}
          filter={formFilter}
          defaultJobId={MALE_SLAYER_JOB_ID}
          stats={stats}
          catalog={catalog}
          isChoicePublic={isChoicePublic}
          onSearch={onFilterChange}
          searched={searched}
          onReset={resetSearch}
        />
      </div>

      {searched && (
        <div className="site-panel">
          <FameRankingList
            filter={filter}
            setLabel={setLabel}
            catalog={catalog}
            onSortChange={sortByColumn}
          />
        </div>
      )}
    </div>
  )
}
