import { type TableColumn, Tooltip, useDataTable } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import type { ReactElement } from 'react'
import {
  type CrystalCell,
  EQUIPMENT_SLOTS,
  type EquipmentBoardRow,
  type EquipmentCharacter,
  HOLDING_RARITIES,
  type HoldingCell
} from '#entities/adventure-guild'
import { oathItemIconOf, useOathCatalog } from '#entities/catalog'
import {
  characterImageUrl,
  displayJobName,
  ItemIcon,
  itemRarityOfGrade,
  Portrait,
  raritySolidOfName
} from '#entities/character'
import { ListBox } from '#shared/ui/ListBox'
import { STICKY_HEAD, STICKY_HEAD_CELL } from './sticky-head'

export const LOADING_ROWS = 4

const CHARACTER_COLUMN = 'w-[232px]'
const SLOT_CELL = 'px-0 text-center'
const EQUIPMENT_PLACEHOLDERS = Array.from({ length: LOADING_ROWS }, () => null)

function CharacterIdentity({ character }: { character: EquipmentCharacter }): React.JSX.Element {
  const image = characterImageUrl(character)
  const job = displayJobName(character, character.role)

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="portrait portrait-sm">
        <Portrait src={image} jobName={character.jobName} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <Link
          to="/c/$serverId/$characterId"
          params={{ serverId: character.serverId, characterId: character.characterId }}
          className="link min-w-0 truncate text-sm font-semibold text-fg"
        >
          {character.characterName}
        </Link>
        {job != null && <span className="min-w-0 truncate text-xs text-fg-subtle">{job}</span>}
      </span>
    </div>
  )
}

function RarityCountTooltip({
  cell,
  children
}: {
  cell: HoldingCell
  children: ReactElement
}): React.JSX.Element {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={0} closeDelay={0} render={children} />
      <Tooltip.Popup side="bottom" sideOffset={8}>
        <dl className="tooltip-card tooltip-card-section min-w-[120px]">
          {cell.rarityCounts.map(({ rarity, count }) => (
            <div key={rarity} className="tooltip-card-row">
              <dt className={raritySolidOfName(rarity)}>{rarity}</dt>
              <dd className="m-0 num text-fg-muted">{`${count}개`}</dd>
            </div>
          ))}
        </dl>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function HoldingIcon({
  cell,
  src
}: {
  cell: HoldingCell | null
  src?: string | null
}): React.JSX.Element | null {
  if (cell === null) {
    return null
  }

  return (
    <RarityCountTooltip cell={cell}>
      <span
        role="img"
        tabIndex={0}
        aria-label={`${cell.rarity} ${cell.itemName}`}
        className="relative inline-block align-middle focus-ring"
      >
        {/* 서약 본체는 Neople 그림이 없어 실패한 뒤 카탈로그 그림이 오므로, src가 바뀌면 실패 상태를 버리고 다시 그린다. */}
        <ItemIcon
          key={src ?? cell.itemId}
          itemId={cell.itemId}
          src={src}
          rarity={itemRarityOfGrade(cell.rarity)}
        />
        {cell.extraCount > 0 && (
          <span className="absolute -right-2 -bottom-1 flex h-4 min-w-4 items-center justify-center rounded-badge border border-line bg-canvas px-1 num text-2xs text-fg-muted">
            {`+${cell.extraCount}`}
          </span>
        )}
      </span>
    </RarityCountTooltip>
  )
}

function useEquipmentTable(rows: readonly (EquipmentBoardRow | null)[], sticky: boolean) {
  const headingClass = sticky ? STICKY_HEAD_CELL : ''
  const slotColumns = EQUIPMENT_SLOTS.map(
    (slot): TableColumn<EquipmentBoardRow | null> => ({
      id: slot,
      header: (
        <th scope="col" className={`${SLOT_CELL} ${headingClass}`}>
          {/* 900px 미만에서는 칸이 좁아 부위 이름이 겹치므로 숨긴다. */}
          <span className="max-md:hidden">{slot}</span>
        </th>
      ),
      cell: (row) => (
        <td className={SLOT_CELL}>
          {row !== null ? (
            <HoldingIcon cell={row.slots.find((entry) => entry.slot === slot)?.cell ?? null} />
          ) : (
            <span className="skeleton inline-block size-game-icon align-middle" />
          )}
        </td>
      )
    })
  )

  return useDataTable({
    data: rows,
    getRowId: (row, index) => {
      const id = row?.character.characterId

      if (id == null) {
        return String(index)
      }

      return id
    },
    columns: [
      {
        id: 'character',
        col: <col className={CHARACTER_COLUMN} />,
        header: (
          <th scope="col" className={headingClass}>
            캐릭터
          </th>
        ),
        cell: (row) => (
          <td className="py-0">
            {row !== null ? (
              <CharacterIdentity character={row.character} />
            ) : (
              <div className="flex items-center gap-3">
                <span className="skeleton portrait-sm" />
                <span className="skeleton-text w-[88px]" />
              </div>
            )}
          </td>
        )
      },
      ...slotColumns
    ]
  })
}

function EquipmentTable({ rows }: { rows: readonly EquipmentBoardRow[] }): React.JSX.Element {
  const table = useEquipmentTable(rows, true)

  return (
    <div className="max-sm:hidden @max-[650px]/site-content:relative @max-[650px]/site-content:overflow-x-auto">
      <table className="table table-fixed @max-[650px]/site-content:min-w-[650px]">
        {table.colgroup}
        <thead className={STICKY_HEAD}>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function EquipmentList({ rows }: { rows: readonly EquipmentBoardRow[] }): React.JSX.Element {
  return (
    <ul className="m-0 list-none p-0 sm:hidden">
      {rows.map(({ character, slots }) => (
        <li
          key={character.characterId}
          className="flex flex-col gap-3 border-t border-line px-4 py-3 first:border-t-0"
        >
          <CharacterIdentity character={character} />
          <dl className="m-0 grid grid-cols-6 gap-x-1 gap-y-2">
            {slots.map(({ slot, cell }) => (
              <div key={slot} className="flex flex-col items-center gap-1">
                <dt className="text-xs text-fg-subtle">{slot}</dt>
                <dd className="m-0 flex size-game-icon">
                  <HoldingIcon cell={cell} />
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  )
}

export function EquipmentSection({
  rows
}: {
  rows: readonly EquipmentBoardRow[]
}): React.JSX.Element {
  return (
    <ListBox name="장비">
      <EquipmentTable rows={rows} />
      <EquipmentList rows={rows} />
    </ListBox>
  )
}

export function EquipmentSkeleton(): React.JSX.Element {
  const table = useEquipmentTable(EQUIPMENT_PLACEHOLDERS, false)

  return (
    <div className="table-scroll" aria-busy="true">
      <table className="table table-fixed">
        {table.colgroup}
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id} aria-hidden="true">
              {row.cells}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CrystalCount({ crystal }: { crystal: CrystalCell | null }): React.JSX.Element | null {
  if (crystal === null) {
    return null
  }

  const rarity = itemRarityOfGrade(crystal.rarity)

  return (
    <span
      role="img"
      aria-label={`${crystal.itemName} ${crystal.count}개`}
      className="inline-flex items-center gap-1 align-middle"
    >
      <ItemIcon itemId={crystal.itemId} rarity={rarity} />
      <span className="num text-xs text-fg-muted">{`+${crystal.count}`}</span>
    </span>
  )
}

function useOathIconOf(): (cell: HoldingCell) => string | null {
  const catalog = useOathCatalog()
  const loaded = catalog.status === 'success' ? catalog.value : null

  return (cell) => {
    if (loaded === null) {
      return null
    }

    const rarity = itemRarityOfGrade(cell.rarity)
    const item = { itemId: cell.itemId, itemName: cell.itemName, rarity }

    return oathItemIconOf(loaded, item)
  }
}

export function OathSection({ rows }: { rows: readonly EquipmentBoardRow[] }): React.JSX.Element {
  const oathIconOf = useOathIconOf()

  const crystalColumns = HOLDING_RARITIES.map(
    (rarity, index): TableColumn<EquipmentBoardRow> => ({
      id: rarity,
      col: <col className="w-[76px] sm:w-[112px]" />,
      header: (
        <th scope="col" className={STICKY_HEAD_CELL}>
          {`${rarity} 결정`}
        </th>
      ),
      cell: ({ crystals }) => (
        <td>
          <CrystalCount crystal={crystals[index] ?? null} />
        </td>
      )
    })
  )

  const table = useDataTable({
    data: rows,
    getRowId: ({ character }) => character.characterId,
    columns: [
      {
        id: 'character',
        col: <col className="sm:w-[232px]" />,
        header: (
          <th scope="col" className={STICKY_HEAD_CELL}>
            캐릭터
          </th>
        ),
        cell: ({ character }) => (
          <td className="py-0">
            <CharacterIdentity character={character} />
          </td>
        )
      },
      {
        id: 'oath',
        col: <col className="max-sm:w-12" />,
        header: (
          <th scope="col" className={STICKY_HEAD_CELL}>
            서약
          </th>
        ),
        cell: ({ oath }) => (
          <td>
            <HoldingIcon cell={oath} src={oath !== null ? oathIconOf(oath) : null} />
          </td>
        )
      },
      ...crystalColumns
    ]
  })

  return (
    <ListBox name="서약">
      <table className="table table-fixed max-sm:[&_:is(th,td):not(:first-child)]:px-1">
        {table.colgroup}
        <thead className={STICKY_HEAD}>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </ListBox>
  )
}
