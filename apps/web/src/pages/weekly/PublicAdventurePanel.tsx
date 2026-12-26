import { DataTable, type TableColumn, TableScroll, useDataTable } from '@dfragon/ui'
import type { PublicAdventure } from '#entities/adventure-guild'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { ROSTER_COMPACT_ONLY, ROSTER_WIDE_ONLY } from './AdventureRosterTable'
import { characterKey } from './api/owned-management'

const columns: readonly TableColumn<PublicAdventure['characters'][number]>[] = [
  {
    id: 'character',
    col: <col />,
    header: <th scope="col">캐릭터</th>,
    cell: (character) => (
      <td className="py-0">
        <CharacterCell
          character={character}
          stackOnCompact
          narrowStatsClassName={ROSTER_COMPACT_ONLY}
          narrowStats={<NarrowStats fame={character.fame} score={character.score} />}
        />
      </td>
    )
  },
  {
    id: 'fame',
    col: <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />,
    header: (
      <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
        명성
      </th>
    ),
    cell: (character) => (
      <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
        <CharacterMetric kind="fame" value={character.fame} />
      </td>
    )
  },
  {
    id: 'score',
    col: <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />,
    header: (
      <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
        점수
      </th>
    ),
    cell: (character) => (
      <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
        <ScoreValue score={character.score} />
      </td>
    )
  }
]

export function PublicAdventurePanel({
  adventure
}: {
  adventure: PublicAdventure
}): React.JSX.Element {
  const table = useDataTable({ data: adventure.characters, columns, getRowId: characterKey })

  return (
    <section className="site-panel">
      <div className="flex items-center gap-2 border-b border-line p-4 md:p-3">
        <h1 className="screen-title">{adventure.adventureName}</h1>
      </div>
      {table.rows.length > 0 ? (
        <TableScroll render={<div className="@container/adventure" />}>
          <DataTable table={table} fixed />
        </TableScroll>
      ) : (
        <StateMessage kind="empty">공개 캐릭터가 없습니다.</StateMessage>
      )}
    </section>
  )
}
