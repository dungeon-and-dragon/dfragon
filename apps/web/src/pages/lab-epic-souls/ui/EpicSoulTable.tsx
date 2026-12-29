import { Collapsible, MotionChevron, IconButton, TableScroll, useDataTable } from '@dfragon/ui'
import { type ComponentPropsWithRef, type ReactNode, useState, useSyncExternalStore } from 'react'
import type { AdventureCharacter } from '#entities/adventure-guild'
import { type OathCatalog, useOathCatalog } from '#entities/catalog'
import { formatCount } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  CharacterCell,
  CharacterMetric,
  FAME_COLUMN,
  NarrowStats,
  SCORE_COLUMN,
  ScoreValue
} from '#widgets/character-table'
import { RankingSetLines } from '#widgets/ranking-filter'
import type { EpicSoulRecoveryResult } from '#pages/lab-epic-souls/api/useEpicSoulRecoveries'
import type { EpicSoulSlot } from '#pages/lab-epic-souls/model/epic-soul-recovery'
import { EpicSoulSlotTable } from './EpicSoulSlotTable'

const EDGE_CELL = 'px-0'
// 검색 화면의 세트 열과 같은 폭이다.
const SET_COLUMN = 'w-[160px] max-sm:hidden'
const SET_CELL = 'py-0 max-sm:hidden'
const WIDE_ONLY = 'max-sm:hidden'
// max-sm:hidden 열은 display: none이라 colSpan이 그 열까지 세면 표에 빈 열이 생긴다. 좁은 화면에서는 보이는 열만 덮는다.
const NARROW_QUERY = '(width < 768px)'
const WIDE_SPANNED_COLUMNS = 5
const NARROW_SPANNED_COLUMNS = 2

function subscribeNarrow(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW_QUERY)
  query.addEventListener('change', onChange)

  return () => query.removeEventListener('change', onChange)
}

function isNarrow(): boolean {
  return window.matchMedia(NARROW_QUERY).matches
}

function isServerNarrow(): boolean {
  return false
}

export function EpicSoulTable({
  characters,
  results,
  preserveRosterOrder = false
}: {
  characters: readonly AdventureCharacter[]
  results: readonly EpicSoulRecoveryResult[]
  preserveRosterOrder?: boolean
}): React.JSX.Element {
  const catalogResult = useOathCatalog()
  const catalog = catalogResult.status === 'success' ? catalogResult.value : null
  const total = results.reduce((sum, result) => {
    if (result.status !== 'success') {
      return sum
    }

    return sum + result.souls.total
  }, 0)

  const rows = characters.map((character, index) => {
    const result = results[index] ?? ({ status: 'loading' } as const)

    return { character, result }
  })

  const table = useDataTable({
    data: rows,
    getRowId: ({ character }) => `${character.serverId}/${character.characterId}`,
    sort: preserveRosterOrder ? undefined : { id: 'souls', desc: true },
    columns: [
      {
        id: 'expand',
        col: <col className="w-[36px]" />,
        header: (
          <th scope="col" className={EDGE_CELL}>
            <span className="sr-only">펼치기</span>
          </th>
        )
      },
      {
        id: 'character',
        header: <th scope="col">캐릭터</th>
      },
      {
        id: 'set',
        col: <col className={SET_COLUMN} />,
        header: (
          <th scope="col" className={WIDE_ONLY}>
            세트
          </th>
        )
      },
      {
        id: 'fame',
        col: <col className={`${FAME_COLUMN} ${WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={`table-num ${WIDE_ONLY}`}>
            명성
          </th>
        )
      },
      {
        id: 'score',
        col: <col className={`${SCORE_COLUMN} ${WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={`table-num ${WIDE_ONLY}`}>
            점수
          </th>
        )
      },
      {
        id: 'souls',
        col: <col className="w-[96px]" />,
        header: (
          <th scope="col" className="table-num">
            에픽 소울
          </th>
        ),
        compare: (a, b) => soulCount(a.result) - soulCount(b.result)
      }
    ]
  })

  return (
    <TableScroll>
      <table className="table table-fixed table-wide max-sm:min-w-0">
        {table.colgroup}
        <thead>{table.header}</thead>
        <tbody>
          <tr>
            <td className={EDGE_CELL} />
            <th scope="row" className="text-left">
              합계
            </th>
            <td className={WIDE_ONLY} />
            <td className={WIDE_ONLY} />
            <td className={WIDE_ONLY} />
            <td className="table-num font-bold">{formatCount(total)}</td>
          </tr>
          {table.rows.map(({ id, original }) => (
            <CharacterRows
              key={id}
              character={original.character}
              catalog={catalog}
              result={original.result}
            />
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

// 받지 못했거나 계산하지 못한 줄은 0개인 줄보다 아래에 둔다.
function soulCount(result: EpicSoulRecoveryResult): number {
  if (result.status !== 'success') {
    return -1
  }

  return result.souls.total
}

function CharacterRows({
  character,
  catalog,
  result
}: {
  character: AdventureCharacter
  catalog: OathCatalog | null
  result: EpicSoulRecoveryResult
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const slots = result.status === 'success' ? result.souls.slots : []
  const expandable = slots.length > 0

  function toggle(): void {
    setExpanded((value) => !value)
  }

  return (
    <>
      <tr>
        <td className={`${EDGE_CELL} text-center`}>
          {expandable && (
            <IconButton
              size="sm"
              aria-expanded={expanded}
              aria-label={`${character.characterName} 부위별 에픽 소울`}
              icon={<MotionChevron variant="tree" open={expanded} className="size-icon-sm" />}
              onClick={toggle}
            />
          )}
        </td>
        {/* 초상화가 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다. */}
        <td className="py-0">
          <CharacterCell
            character={character}
            narrowStats={<NarrowStats fame={character.fame} score={character.score} />}
          />
        </td>
        <td className={SET_CELL}>
          <RankingSetLines character={character} catalog={catalog} />
        </td>
        <td className={`table-num ${WIDE_ONLY}`}>
          <CharacterMetric kind="fame" value={character.fame} />
        </td>
        <td className={`table-num ${WIDE_ONLY}`}>
          <ScoreValue score={character.score} />
        </td>
        <RecoveryCell result={result} />
      </tr>
      {expandable && (
        <Collapsible.Root open={expanded} render={renderRows}>
          <Collapsible.Panel render={<SlotRow slots={slots} />} />
        </Collapsible.Root>
      )}
    </>
  )
}

function renderRows({ children }: { children?: ReactNode }) {
  return <>{children}</>
}

function SlotRow({
  slots,
  ...panel
}: { slots: readonly EpicSoulSlot[] } & ComponentPropsWithRef<'div'>): React.JSX.Element {
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrow, isServerNarrow)

  return (
    <tr>
      <td className="h-auto p-0" />
      <td
        colSpan={narrow ? NARROW_SPANNED_COLUMNS : WIDE_SPANNED_COLUMNS}
        className="h-auto bg-inset p-0"
      >
        <div {...panel}>
          <EpicSoulSlotTable slots={slots} />
        </div>
      </td>
    </tr>
  )
}

function RecoveryCell({ result }: { result: EpicSoulRecoveryResult }): React.JSX.Element {
  switch (result.status) {
    case 'loading':
      return (
        <td>
          <span aria-label="받는 중" className="skeleton h-[14px]" />
        </td>
      )
    case 'missing':
    case 'error':
      return <td className="table-num text-fg-muted">{MISSING_VALUE}</td>
    case 'success':
      return <td className="table-num font-semibold">{formatCount(result.souls.total)}</td>
  }
}
