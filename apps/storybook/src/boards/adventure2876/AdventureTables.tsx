import { Button, Checkbox, CheckIcon, IconButton, Switch } from '@dfragon/ui'
import { useState } from 'react'
import { RANKING_JOBS } from '#entities/character'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import {
  CharacterCell,
  CharacterMetric,
  FAME_COLUMN,
  NarrowStats,
  SCORE_COLUMN,
  ScoreValue
} from '#widgets/character-table'
import { growSprite } from '#widgets/ranking-filter'
import {
  type BoardMember,
  type GuildConfig,
  type GuildId,
  WEEKLY_COLUMNS,
  guildColorClass,
  guildDisplayName,
  isClearedColumn
} from './adventure2876.data'

function EyeIcon({ visible }: { visible: boolean }): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className="size-icon-sm"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.75" />
      {!visible && <path d="m3 3 18 18" />}
    </svg>
  )
}

function MemberPortrait({ row }: { row: BoardMember }): React.JSX.Element {
  const job = RANKING_JOBS.find((option) => option.name === row.jobName)
  const growName = row.jobGrowName?.replace('眞 ', '')
  const grow = job?.grows.find(
    (option) => option.name === growName && (!option.role || option.role === row.role)
  )
  const sprite = job !== undefined && grow !== undefined ? growSprite(job, grow) : undefined

  if (sprite === undefined) {
    return <span className="absolute inset-0 bg-inset" />
  }

  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 bg-no-repeat"
      style={{
        backgroundImage: `url(${sprite.src})`,
        backgroundSize: '839px auto',
        backgroundPosition: `-${sprite.x + 30}px -${sprite.y + 1}px`
      }}
    />
  )
}

function ClearCellMark({ cleared }: { cleared: boolean }): React.JSX.Element {
  if (cleared) {
    return <CheckIcon className="inline-block size-icon-sm align-middle text-fg-success" />
  }

  return <span aria-hidden="true" className="adv2876-clear-unchecked" />
}

function MobileWeeklyCluster({ row }: { row: BoardMember }): React.JSX.Element {
  if (!row.weekly) {
    return <span className="badge bg-inset text-fg-subtle">제외</span>
  }

  return (
    <span className="adv2876-mobile-clears" aria-label="주간 클리어 현황">
      {WEEKLY_COLUMNS.map((column) => {
        const cleared = isClearedColumn(row, column)

        return (
          <span
            key={`${column.clear.kind}/${column.clear.name}`}
            title={`${column.label} ${cleared ? '완료' : '미완료'}`}
            className={`adv2876-clear-dot ${cleared ? 'adv2876-clear-dot-done' : 'adv2876-clear-dot-todo'}`}
          />
        )
      })}
    </span>
  )
}

function sortByFame(
  rows: readonly BoardMember[],
  direction: SortDirection
): readonly BoardMember[] {
  if (direction === 'descending') {
    return rows.toSorted((left, right) => (right.fame ?? -1) - (left.fame ?? -1))
  }

  return rows.toSorted((left, right) => (left.fame ?? Infinity) - (right.fame ?? Infinity))
}

function GuildChip({ guild }: { guild: GuildConfig }): React.JSX.Element {
  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <span aria-hidden="true" className={`adv2876-dot ${guildColorClass(guild.color)}`} />
      <span className="truncate">{guildDisplayName(guild)}</span>
    </span>
  )
}

function OwnerRow({
  row,
  guild,
  showGuild,
  canManageVisibility,
  onToggleVisibility
}: {
  row: BoardMember
  guild: GuildConfig | undefined
  showGuild: boolean
  canManageVisibility: boolean
  onToggleVisibility?: (characterId: string) => void
}): React.JSX.Element {
  function handleVisibility(): void {
    onToggleVisibility?.(row.characterId)
  }

  return (
    <tr className={canManageVisibility && !row.visible ? 'adv2876-row-hidden' : undefined}>
      <td className="py-0">
        <CharacterCell
          character={row}
          stackOnCompact
          portrait={<MemberPortrait row={row} />}
          narrowStats={
            <>
              <NarrowStats fame={row.fame} score={row.score} />
              {showGuild && guild !== undefined && (
                <>
                  <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
                  <span className="inline-flex min-w-0 items-center gap-1 text-fg-muted">
                    <span
                      aria-hidden="true"
                      className={`adv2876-dot ${guildColorClass(guild.color)}`}
                    />
                    <span className="truncate">{guildDisplayName(guild)}</span>
                  </span>
                </>
              )}
            </>
          }
        />
      </td>
      {showGuild && (
        <td className="text-fg-muted @max-[980px]/adventure:hidden">
          {guild !== undefined ? <GuildChip guild={guild} /> : row.adventureName}
        </td>
      )}
      <td className="table-num @max-[980px]/adventure:hidden">
        <CharacterMetric kind="fame" value={row.fame} />
      </td>
      <td className="table-num @max-[980px]/adventure:hidden">
        <ScoreValue score={row.score} />
      </td>
      {WEEKLY_COLUMNS.map((column) => (
        <td
          key={`${column.clear.kind}/${column.clear.name}`}
          className="text-center @max-[980px]/adventure:hidden"
        >
          {row.weekly ? (
            <ClearCellMark cleared={isClearedColumn(row, column)} />
          ) : (
            <span className="text-xs text-fg-subtle">제외</span>
          )}
        </td>
      ))}
      <td className="text-center @min-[980px]/adventure:hidden">
        <MobileWeeklyCluster row={row} />
      </td>
      {canManageVisibility && (
        <td className="text-center">
          <div className="inline-flex items-center justify-center">
            <span className="@max-[980px]/adventure:hidden">
              <Button
                size="sm"
                variant="ghost"
                aria-label={`${row.characterName} ${row.visible ? '숨기기' : '공개하기'}`}
                aria-pressed={!row.visible}
                onClick={handleVisibility}
              >
                <EyeIcon visible={row.visible} />
                {row.visible ? '공개' : '숨김'}
              </Button>
            </span>
            <span className="@min-[980px]/adventure:hidden">
              <IconButton
                size="sm"
                type="button"
                aria-label={`${row.characterName} ${row.visible ? '숨기기' : '공개하기'}`}
                pressed={!row.visible}
                icon={<EyeIcon visible={row.visible} />}
                onClick={handleVisibility}
              />
            </span>
          </div>
        </td>
      )}
    </tr>
  )
}

export function OwnerWeeklyTable({
  rows,
  guildsById,
  showGuild = false,
  canManageVisibility = true,
  onToggleVisibility
}: {
  rows: readonly BoardMember[]
  guildsById: ReadonlyMap<GuildId, GuildConfig>
  showGuild?: boolean
  canManageVisibility?: boolean
  onToggleVisibility?: (characterId: string) => void
}): React.JSX.Element {
  const [direction, setDirection] = useState<SortDirection>('descending')
  const sortedRows = sortByFame(rows, direction)

  function toggleFame(): void {
    setDirection((current) => (current === 'descending' ? 'ascending' : 'descending'))
  }

  return (
    <table className="table table-fixed">
      <colgroup>
        <col />
        {showGuild && <col className="w-[124px] @max-[980px]/adventure:hidden" />}
        <col className={`${FAME_COLUMN} @max-[980px]/adventure:hidden`} />
        <col className={`${SCORE_COLUMN} @max-[980px]/adventure:hidden`} />
        {WEEKLY_COLUMNS.map((column) => (
          <col
            key={`${column.clear.kind}/${column.clear.name}`}
            className="w-[76px] @max-[980px]/adventure:hidden"
          />
        ))}
        <col className="w-[64px] @min-[980px]/adventure:hidden" />
        {canManageVisibility && <col className="w-[88px] @max-[980px]/adventure:w-[52px]" />}
      </colgroup>
      <thead>
        <tr>
          <th scope="col">캐릭터</th>
          {showGuild && (
            <th scope="col" className="@max-[980px]/adventure:hidden">
              모험단
            </th>
          )}
          <SortableHeading
            label="명성"
            direction={direction}
            sorted
            onSort={toggleFame}
            className="table-num @max-[980px]/adventure:hidden"
          />
          <th scope="col" className="table-num @max-[980px]/adventure:hidden">
            점수
          </th>
          {WEEKLY_COLUMNS.map((column) => (
            <th
              key={`${column.clear.kind}/${column.clear.name}`}
              scope="col"
              className="text-center @max-[980px]/adventure:hidden"
            >
              {column.label}
            </th>
          ))}
          <th scope="col" className="text-center @min-[980px]/adventure:hidden">
            숙제
          </th>
          {canManageVisibility && (
            <th scope="col" className="text-center">
              공개
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((row) => (
          <OwnerRow
            key={row.characterId}
            row={row}
            guild={guildsById.get(row.guildId)}
            showGuild={showGuild}
            canManageVisibility={canManageVisibility}
            onToggleVisibility={onToggleVisibility}
          />
        ))}
      </tbody>
    </table>
  )
}

function SettingsRow({
  row,
  checked,
  onSelect,
  onToggleWeekly,
  onToggleVisibility
}: {
  row: BoardMember
  checked: boolean
  onSelect: (characterId: string) => void
  onToggleWeekly: (characterId: string) => void
  onToggleVisibility: (characterId: string) => void
}): React.JSX.Element {
  function handleSelect(): void {
    onSelect(row.characterId)
  }

  function handleWeekly(): void {
    onToggleWeekly(row.characterId)
  }

  function handleVisibility(): void {
    onToggleVisibility(row.characterId)
  }

  return (
    <tr
      aria-selected={checked ? 'true' : undefined}
      className={!row.visible ? 'adv2876-row-hidden' : undefined}
    >
      <td>
        <Checkbox
          aria-label={`${row.characterName} 선택`}
          checked={checked}
          onCheckedChange={handleSelect}
        />
      </td>
      <td className="py-0">
        <CharacterCell
          character={row}
          stackOnCompact
          portrait={<MemberPortrait row={row} />}
          narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
        />
      </td>
      <td className="table-num @max-[980px]/adventure:hidden">
        <CharacterMetric kind="fame" value={row.fame} />
      </td>
      <td className="table-num @max-[980px]/adventure:hidden">
        <ScoreValue score={row.score} />
      </td>
      <td className="text-center">
        <div className="inline-flex items-center justify-center gap-2">
          <Switch
            checked={row.weekly}
            aria-label={`${row.characterName} 숙제 ${row.weekly ? '제외' : '포함'}`}
            onCheckedChange={handleWeekly}
          />
          <span className="w-[24px] text-left text-xs text-fg-muted @max-[980px]/adventure:hidden">
            {row.weekly ? '포함' : '제외'}
          </span>
        </div>
      </td>
      <td className="text-center">
        <span className="@max-[980px]/adventure:hidden">
          <Button
            size="sm"
            variant="ghost"
            aria-label={`${row.characterName} ${row.visible ? '숨기기' : '공개하기'}`}
            aria-pressed={!row.visible}
            onClick={handleVisibility}
          >
            <EyeIcon visible={row.visible} />
            {row.visible ? '공개' : '숨김'}
          </Button>
        </span>
        <span className="@min-[980px]/adventure:hidden">
          <IconButton
            size="sm"
            type="button"
            aria-label={`${row.characterName} ${row.visible ? '숨기기' : '공개하기'}`}
            pressed={!row.visible}
            icon={<EyeIcon visible={row.visible} />}
            onClick={handleVisibility}
          />
        </span>
      </td>
    </tr>
  )
}

export function SettingsMemberTable({
  rows,
  selected,
  onSelect,
  onSelectAll,
  onToggleWeekly,
  onToggleVisibility
}: {
  rows: readonly BoardMember[]
  selected: readonly string[]
  onSelect: (characterId: string) => void
  onSelectAll: (checked: boolean) => void
  onToggleWeekly: (characterId: string) => void
  onToggleVisibility: (characterId: string) => void
}): React.JSX.Element {
  const allSelected = rows.length > 0 && rows.every((row) => selected.includes(row.characterId))

  function handleSelectAll(next: boolean): void {
    onSelectAll(next)
  }

  return (
    <table className="table table-fixed">
      <colgroup>
        <col className="w-[44px] @max-[980px]/adventure:w-[40px]" />
        <col />
        <col className={`${FAME_COLUMN} @max-[980px]/adventure:hidden`} />
        <col className={`${SCORE_COLUMN} @max-[980px]/adventure:hidden`} />
        <col className="w-[96px] @max-[980px]/adventure:w-[56px]" />
        <col className="w-[88px] @max-[980px]/adventure:w-[52px]" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">
            <Checkbox
              aria-label="전체 선택"
              checked={allSelected}
              onCheckedChange={handleSelectAll}
            />
          </th>
          <th scope="col">캐릭터</th>
          <th scope="col" className="table-num @max-[980px]/adventure:hidden">
            명성
          </th>
          <th scope="col" className="table-num @max-[980px]/adventure:hidden">
            점수
          </th>
          <th scope="col" className="text-center">
            숙제
          </th>
          <th scope="col" className="text-center">
            공개
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <SettingsRow
            key={row.characterId}
            row={row}
            checked={selected.includes(row.characterId)}
            onSelect={onSelect}
            onToggleWeekly={onToggleWeekly}
            onToggleVisibility={onToggleVisibility}
          />
        ))}
      </tbody>
    </table>
  )
}

export function PublicMemberTable({ rows }: { rows: readonly BoardMember[] }): React.JSX.Element {
  const [direction, setDirection] = useState<SortDirection>('descending')
  const sortedRows = sortByFame(rows, direction)

  function toggleFame(): void {
    setDirection((current) => (current === 'descending' ? 'ascending' : 'descending'))
  }

  return (
    <table className="table table-fixed">
      <colgroup>
        <col />
        <col className={`${FAME_COLUMN} @max-[980px]/adventure:hidden`} />
        <col className={`${SCORE_COLUMN} @max-[980px]/adventure:hidden`} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">캐릭터</th>
          <SortableHeading
            label="명성"
            direction={direction}
            sorted
            onSort={toggleFame}
            className="table-num @max-[980px]/adventure:hidden"
          />
          <th scope="col" className="table-num @max-[980px]/adventure:hidden">
            점수
          </th>
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((row) => (
          <tr key={row.characterId}>
            <td className="py-0">
              <CharacterCell
                character={row}
                stackOnCompact
                portrait={<MemberPortrait row={row} />}
                narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
              />
            </td>
            <td className="table-num @max-[980px]/adventure:hidden">
              <CharacterMetric kind="fame" value={row.fame} />
            </td>
            <td className="table-num @max-[980px]/adventure:hidden">
              <ScoreValue score={row.score} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
