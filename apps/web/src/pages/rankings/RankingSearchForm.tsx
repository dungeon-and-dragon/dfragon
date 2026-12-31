import { useState } from 'react'
import type { OathCatalog } from '#entities/catalog'
import {
  type FameRankingFilter,
  type FameRankingSetFilter,
  type IsFilterChoicePublic,
  type ItemStats,
  type SetStats,
  type SkillEvolutionChoice,
  useItemStats
} from '#entities/ranking'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import {
  type FilterRow,
  hasRankingFilter,
  hasSearchCondition,
  RankingFilterBox,
  RankingSetFilter,
  UniqueItemSelect,
  useSkillEvolutionRow,
  WeaponSelect,
  itemChoicesOf,
  itemIdsInStats,
  setChoicesOf
} from '#widgets/ranking-filter'
import { type SearchCriterion, SearchCriterionFilter } from './SearchCriterionFilter'
import { criterionFilterOf, rangeOfFilter, scoreSortOf, searchRangeOf } from './search-range'

function loadedValue<Value>(result: LoadedResult<Value>): Value | null {
  if (result.status !== 'success') {
    return null
  }

  return result.value
}

function textOf(bound: number | undefined): string {
  if (bound === undefined) {
    return ''
  }

  return String(bound)
}

export function RankingSearchForm({
  filter,
  defaultJobId,
  stats,
  catalog,
  isChoicePublic,
  searched,
  onSearch,
  onReset
}: {
  filter: FameRankingFilter
  defaultJobId: string
  stats: SetStats | null
  catalog: OathCatalog | null
  isChoicePublic: IsFilterChoicePublic
  searched: boolean
  onSearch: (filter: FameRankingFilter) => void
  onReset: () => void
}): React.JSX.Element {
  const initialRange = rangeOfFilter(filter)
  const [chosen, setChosen] = useState(filter)
  const [fromText, setFromText] = useState(textOf(initialRange.from))
  const [toText, setToText] = useState(textOf(initialRange.to))
  const { jobId, jobGrowId, role, itemIds: chosenItemIds = [] } = chosen
  const itemStats: ItemStats | null = loadedValue(useItemStats({ jobId, jobGrowId, role }))
  // 직업이나 전직을 바꾸면 새 전직의 아이템 통계를 받은 뒤 그 통계에 없는 itemId(그 전직이 끼지 않는 무기)를 뺀다.
  const itemIds = itemStats !== null ? itemIdsInStats(itemStats, chosenItemIds) : chosenItemIds
  const draft = itemIds.length !== chosenItemIds.length ? { ...chosen, itemIds } : chosen
  const { sort } = draft
  const range = searchRangeOf(fromText, toText)
  const pending = range !== null ? { ...draft, ...criterionFilterOf(sort, range) } : draft
  const { jobId: _jobId, ...otherFilters } = pending
  const atDefault = jobId === defaultJobId && range !== null && !hasRankingFilter(otherFilters)
  const choices = setChoicesOf(stats, catalog, draft, isChoicePublic)
  const itemChoices = itemChoicesOf(itemStats, jobId !== undefined, isChoicePublic)

  function changeSets(sets: FameRankingSetFilter): void {
    const { equipmentSetId: _equipment, oathSetId: _oath, oathSetOption: _option, ...rest } = draft

    setChosen({ ...rest, ...sets })
  }

  function changeJob(next: FameRankingFilter): void {
    const nextSort = next.sort !== undefined ? scoreSortOf(next) : undefined

    setChosen({ ...next, sort: nextSort })
  }

  // 기준을 바꾸면 넣어 둔 범위는 다른 기준의 값이라 비운다.
  function changeCriterion(next: SearchCriterion): void {
    const nextSort = next === 'score' ? scoreSortOf(draft) : undefined
    const criterionFilter = criterionFilterOf(nextSort, {})

    setChosen({ ...draft, ...criterionFilter })
    setFromText('')
    setToText('')
  }

  function changeItems(next: readonly string[]): void {
    setChosen({ ...draft, itemIds: next })
  }

  function changeEvolutions(next: readonly SkillEvolutionChoice[]): void {
    setChosen({ ...draft, evolutions: next })
  }

  const evolutionRow = useSkillEvolutionRow(draft, changeEvolutions)

  function resetFilter(): void {
    setChosen({ jobId: defaultJobId })
    setFromText('')
    setToText('')
    onReset()
  }

  const canSearch = range !== null && hasSearchCondition(pending)

  function search(): void {
    if (canSearch) {
      onSearch(pending)
    }
  }

  const rows: readonly FilterRow[] = [
    {
      label: '장비',
      hideLabelOnMobile: true,
      content: (
        <div className="flex flex-wrap gap-2">
          <WeaponSelect choices={itemChoices} itemIds={itemIds} onChange={changeItems} />
          <UniqueItemSelect choices={itemChoices} itemIds={itemIds} onChange={changeItems} />
        </div>
      )
    },
    {
      label: '세트',
      hideLabelOnMobile: true,
      content: <RankingSetFilter choices={choices} filter={draft} onChange={changeSets} />
    },
    ...(evolutionRow !== null ? [evolutionRow] : [])
  ]

  const criterionRow: FilterRow = {
    label: '검색 기준',
    content: (
      <SearchCriterionFilter
        criterion={sort === undefined ? 'fame' : 'score'}
        fromText={fromText}
        toText={toText}
        invalid={range === null}
        onCriterionChange={changeCriterion}
        onFromTextChange={setFromText}
        onToTextChange={setToText}
        onSubmit={search}
      />
    )
  }

  return (
    <RankingFilterBox
      filter={pending}
      onChange={changeJob}
      onReset={resetFilter}
      resetDisabled={!searched && atDefault}
      onConfirm={search}
      confirmDisabled={!canSearch}
      rows={rows}
      criterionRow={criterionRow}
    />
  )
}
