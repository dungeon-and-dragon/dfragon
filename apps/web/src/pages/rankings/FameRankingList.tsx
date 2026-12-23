import { StateMessage } from '#shared/ui/StateMessage'
import { Pagination } from '@dfragon/ui'
import { useState } from 'react'
import type { OathCatalog } from '#entities/catalog'
import {
  type Affiliation,
  CharacterTable,
  type CharacterTableColumnLayout,
  type CharacterTableDetail,
  defaultCharacterColumnLayout,
  hasCharacterColumnLayoutChanges,
  RANKING_COLUMN_ORDER,
  type SortedColumn
} from '#widgets/character-table'
import { type ColumnSettingItem, reorderColumnIds } from '#shared/ui/table-column-layout'
import { ListBox } from '#shared/ui/ListBox'
import { TableColumnSettings } from '#shared/ui/TableColumnSettings'
import {
  evolutionsQueryText,
  type FameRankingFilter,
  type RankedCharacter,
  useFameRanking
} from '#entities/ranking'
import { RankingSetLines, rankingName } from '#widgets/ranking-filter'

const LOADING_ROWS = 5
const FAILURE_MESSAGE = '검색 결과를 받지 못했습니다.'
// 세트 열이 길드 열 자리를 쓴다.
const AFFILIATIONS: readonly Affiliation[] = ['adventure']

function setColumnOf(catalog: OathCatalog | null): CharacterTableDetail<RankedCharacter> {
  return {
    name: '세트',
    render: (row) => <RankingSetLines character={row} catalog={catalog} />
  }
}

const RANKING_COLUMN_LABELS: Readonly<Record<string, string>> = {
  character: '캐릭터',
  detail: '세트',
  fame: '명성',
  score: '점수',
  adventure: '모험단'
}

function rankingSettingItems(layout: CharacterTableColumnLayout): ColumnSettingItem[] {
  const pinnedLeft = new Set(layout.columnPinning.left)

  return layout.columnOrder.map((id) => {
    const isCharacter = id === 'character'
    const label = RANKING_COLUMN_LABELS[id] ?? id
    const visible = isCharacter || layout.columnVisibility[id] !== false
    const pinned = pinnedLeft.has(id)

    return {
      id,
      label,
      visible,
      canHide: !isCharacter,
      canReorder: !isCharacter,
      pinned
    }
  })
}

export function FameRankingList({
  filter,
  setLabel,
  catalog,
  onSortChange
}: {
  filter: FameRankingFilter
  setLabel: string | null
  catalog: OathCatalog | null
  onSortChange: (column: SortedColumn) => void
}): React.JSX.Element {
  const name = rankingName(filter, setLabel)
  const sortedBy: SortedColumn = filter.sort !== undefined ? 'score' : 'fame'
  const [columnLayout, setColumnLayout] = useState<CharacterTableColumnLayout>(() =>
    defaultCharacterColumnLayout(RANKING_COLUMN_ORDER, ['character'])
  )

  function handleToggleVisibility(id: string, visible: boolean): void {
    setColumnLayout((current) => ({
      ...current,
      columnVisibility: { ...current.columnVisibility, [id]: visible }
    }))
  }

  function handleMoveColumn(fromId: string, toId: string): void {
    setColumnLayout((current) => {
      const columnOrder = reorderColumnIds(current.columnOrder, RANKING_COLUMN_ORDER, fromId, toId)

      return { ...current, columnOrder }
    })
  }

  function handleResetColumns(): void {
    setColumnLayout(defaultCharacterColumnLayout(RANKING_COLUMN_ORDER, ['character']))
  }

  const actions = (
    <div className="max-sm:hidden">
      <TableColumnSettings
        items={rankingSettingItems(columnLayout)}
        hasChanges={hasCharacterColumnLayoutChanges(columnLayout, RANKING_COLUMN_ORDER, [
          'character'
        ])}
        onToggleVisibility={handleToggleVisibility}
        onMoveColumn={handleMoveColumn}
        onReset={handleResetColumns}
      />
    </div>
  )

  return (
    <ListBox name={name} actions={actions}>
      <RankingPages
        key={[
          filter.jobId,
          filter.jobGrowId,
          filter.role,
          filter.equipmentSetId,
          filter.oathSetId,
          filter.oathSetOption,
          filter.itemIds?.join(','),
          evolutionsQueryText(filter.evolutions ?? []),
          filter.sort,
          filter.fameFrom,
          filter.fameTo,
          filter.scoreFrom,
          filter.scoreTo
        ].join('/')}
        filter={filter}
        catalog={catalog}
        sortedBy={sortedBy}
        onSortChange={onSortChange}
        columnLayout={columnLayout}
        onColumnLayoutChange={setColumnLayout}
      />
    </ListBox>
  )
}

function RankingPages({
  filter,
  catalog,
  sortedBy,
  onSortChange,
  columnLayout,
  onColumnLayoutChange
}: {
  filter: FameRankingFilter
  catalog: OathCatalog | null
  sortedBy: SortedColumn
  onSortChange: (column: SortedColumn) => void
  columnLayout: CharacterTableColumnLayout
  onColumnLayoutChange: (layout: CharacterTableColumnLayout) => void
}): React.JSX.Element {
  const [page, setPage] = useState(1)
  const result = useFameRanking(filter, page)

  function table(rows: readonly RankedCharacter[], waiting: boolean): React.JSX.Element {
    return (
      <CharacterTable
        rows={rows}
        detail={setColumnOf(catalog)}
        affiliations={AFFILIATIONS}
        ranked={false}
        pinCharacter
        configurableColumns
        columnLayout={columnLayout}
        onColumnLayoutChange={onColumnLayoutChange}
        scorePlacement="column"
        sortedBy={sortedBy}
        onSortChange={onSortChange}
        loadingRows={waiting ? LOADING_ROWS : undefined}
      />
    )
  }

  switch (result.status) {
    case 'loading':
      return (
        // 필터를 바꿔 다시 받는 동안 문서가 짧아져 스크롤이 위로 밀리지 않게 화면 높이만큼 자리를 둔다.
        <div aria-busy="true" className="min-h-dvh">
          {table([], true)}
        </div>
      )
    case 'error':
      return (
        <>
          <StateMessage kind="error">{FAILURE_MESSAGE}</StateMessage>
          {page > 1 && <Pagination page={page} pageCount={page} onPageChange={setPage} />}
        </>
      )
    case 'success': {
      const { characters, pageCount } = result.value
      const waiting = result.value.page !== page

      if (pageCount === 0) {
        return <StateMessage kind="empty">조건에 맞는 캐릭터가 없습니다.</StateMessage>
      }

      return (
        <>
          <div aria-busy={waiting ? 'true' : undefined}>
            {table(waiting ? [] : characters, waiting)}
          </div>
          <Pagination page={page} pageCount={pageCount} onPageChange={setPage} disabled={waiting} />
        </>
      )
    }
  }
}
