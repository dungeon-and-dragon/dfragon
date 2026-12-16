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
  role
}: {
  rows: readonly Row[]
  role: 'dealer' | 'buffer'
}): React.JSX.Element {
  const scoreKind = role === 'buffer' ? 'buff' : 'equipment'
  const scoreLabel = role === 'buffer' ? '버프 점수' : '장비 점수'
  const [direction, setDirection] = useState<SortDirection>('descending')
  const missingFame = direction === 'ascending' ? Infinity : -Infinity
  const sortOrder = direction === 'ascending' ? 1 : -1
  const sorted = rows.toSorted((left, right) => {
    const leftFame = left.fame.baseline ?? left.fameForSort ?? missingFame
    const rightFame = right.fame.baseline ?? right.fameForSort ?? missingFame

    return sortOrder * (leftFame - rightFame)
  })

  function toggleFame(): void {
    setDirection(direction === 'descending' ? 'ascending' : 'descending')
  }

  return (
    <table className="table table-fixed">
      <colgroup>
        <col className={`${RANK_COLUMN} max-md:hidden`} />
        <col />
        <col className="w-[29%] max-md:hidden" />
        <col className="w-[144px] max-md:hidden" />
        <col className="w-[164px] max-md:hidden" />
        <col className="w-[152px] md:hidden" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" className="table-num max-md:hidden">
            #
          </th>
          <th scope="col">캐릭터</th>
          <th scope="col" className="max-md:hidden">
            현재 마법부여
          </th>
          <SortableHeading
            label="명성"
            direction={direction}
            sorted
            onSort={toggleFame}
            className="table-num max-md:hidden"
          />
          <th scope="col" className="table-num max-md:hidden">
            {scoreLabel}
          </th>
          <SortableHeading
            label={`명성, ${scoreLabel}`}
            direction={direction}
            sorted
            onSort={toggleFame}
            className="table-num md:hidden"
          />
        </tr>
      </thead>
      <tbody>
        {sorted.map(({ id, character, enchant, fame, score }, index) => {
          const fameValue = (
            <CharacterMetric kind="fame" value={fame.baseline} simulated={fame.simulated} />
          )
          const scoreValue = (
            <CharacterMetric
              kind={scoreKind}
              value={score.baseline}
              simulated={score.simulated}
              approximateNote={
                score.baselineSource
                  ? approximateScoreNote(score.baselineSource, scoreLabel)
                  : undefined
              }
              approximateDelta={Boolean(score.baselineSource || score.simulatedSource)}
            />
          )

          return (
            <tr key={id}>
              <td className="table-num max-md:hidden">
                <RankNumber rank={index + 1} />
              </td>
              <td className="md:py-0">
                {character}
                <div className="mt-1 whitespace-normal break-keep text-xs md:hidden">{enchant}</div>
              </td>
              <td className="whitespace-normal break-keep max-md:hidden">{enchant}</td>
              <td className="table-num max-md:hidden">{fameValue}</td>
              <td className="table-num max-md:hidden">{scoreValue}</td>
              <td className="table-num md:hidden">
                <div className="grid gap-1 text-xs">
                  <div>{fameValue}</div>
                  <div>{scoreValue}</div>
                </div>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
