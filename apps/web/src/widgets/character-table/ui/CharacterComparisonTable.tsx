import { DataTable, useDataTable } from '@dfragon/ui'
import { approximateScoreNote } from '#entities/character'
import { type ReactNode, useState } from 'react'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import { CharacterMetric } from './CharacterMetric'
import { RankNumber } from './RankNumber'
import { RANK_COLUMN } from './table-columns'

type Metric = { baseline: number | null; simulated: number | null }
type Row = {
  id: string
  character: ReactNode
  enchant: ReactNode
  fame: Metric
  fameForSort?: number | null
  score: Metric & { baselineSource?: string; simulatedSource?: string }
}

export function CharacterComparisonTable({
  rows,
  role,
  compact = false,
  initialFameSort = 'descending'
}: {
  rows: readonly Row[]
  role: 'dealer' | 'buffer'
  compact?: boolean
  initialFameSort?: SortDirection | null
}): React.JSX.Element {
  const scoreKind = role === 'buffer' ? 'buff' : 'equipment'
  const scoreLabel = role === 'buffer' ? '버프 점수' : '장비 점수'
  const [direction, setDirection] = useState<SortDirection | null>(initialFameSort)
  const sorted = direction !== null
  const rankColumn = compact ? 'w-[44px]' : RANK_COLUMN
  const enchantColumn = compact ? 'w-[23%]' : 'w-[29%]'

  function toggleFame(): void {
    if (initialFameSort === null && direction === 'ascending') {
      setDirection(null)

      return
    }

    setDirection(direction === 'descending' ? 'ascending' : 'descending')
  }

  function fameValue({ fame }: Row): React.JSX.Element {
    return <CharacterMetric kind="fame" value={fame.baseline} simulated={fame.simulated} />
  }

  function scoreValue({ score }: Row): React.JSX.Element {
    return (
      <CharacterMetric
        kind={scoreKind}
        value={score.baseline}
        simulated={score.simulated}
        approximateNote={
          score.baselineSource ? approximateScoreNote(score.baselineSource, scoreLabel) : undefined
        }
        approximateDelta={Boolean(score.baselineSource || score.simulatedSource)}
      />
    )
  }

  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.id,
    sort: sorted ? { id: 'fame', desc: direction === 'descending' } : undefined,
    columns: [
      {
        id: 'rank',
        col: <col className={`${rankColumn} max-md:hidden`} />,
        header: (
          <th scope="col" className="table-num max-md:hidden">
            #
          </th>
        ),
        cell: (_, index) => (
          <td className="table-num max-md:hidden">
            <RankNumber rank={index + 1} />
          </td>
        )
      },
      {
        id: 'character',
        header: <th scope="col">캐릭터</th>,
        cell: ({ character, enchant }) => (
          <td className="md:py-0">
            {character}
            <div className="mt-1 whitespace-normal break-keep text-xs md:hidden">{enchant}</div>
          </td>
        )
      },
      {
        id: 'enchant',
        col: <col className={`${enchantColumn} max-md:hidden`} />,
        header: (
          <th scope="col" className="max-md:hidden">
            현재 마법부여
          </th>
        ),
        cell: ({ enchant }) => (
          <td className="whitespace-normal break-keep max-md:hidden">{enchant}</td>
        )
      },
      {
        id: 'fame',
        col: <col className="w-[144px] max-md:hidden" />,
        header: (
          <SortableHeading
            label="명성"
            direction={direction ?? 'descending'}
            sorted={sorted}
            onSort={toggleFame}
            className="table-num max-md:hidden"
          />
        ),
        cell: (row) => <td className="table-num max-md:hidden">{fameValue(row)}</td>,
        sortValue: ({ fame, fameForSort }) => {
          const baseline = fame.baseline

          if (baseline == null) {
            return fameForSort
          }

          return baseline
        }
      },
      {
        id: 'score',
        col: <col className="w-[164px] max-md:hidden" />,
        header: (
          <th scope="col" className="table-num max-md:hidden">
            {scoreLabel}
          </th>
        ),
        cell: (row) => <td className="table-num max-md:hidden">{scoreValue(row)}</td>
      },
      {
        id: 'narrowStats',
        col: <col className="w-[152px] md:hidden" />,
        header: (
          <SortableHeading
            label={`명성, ${scoreLabel}`}
            direction={direction ?? 'descending'}
            sorted={sorted}
            onSort={toggleFame}
            className="table-num md:hidden"
          />
        ),
        cell: (row) => (
          <td className="table-num md:hidden">
            <div className="grid gap-1 text-xs">
              <div>{fameValue(row)}</div>
              <div>{scoreValue(row)}</div>
            </div>
          </td>
        )
      }
    ]
  })

  return <DataTable table={table} fixed />
}
