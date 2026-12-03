import { useState } from 'react'
import { SkillSprite } from '#entities/catalog'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import {
  type SkillRateSort,
  type SkillRateTableRow,
  sortSkillRateRows,
  type ValueTone,
  valueTiersOf,
  valueToneOf
} from '#pages/character-skill-rates/lib/skill-rate-rows'

const integer = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

// 600px 미만에서는 스킬, 퍼쿨, SP 효율 열만 남기고 스킬 레벨과 쿨타임을 스킬 칸 둘째 줄에 둔다.
const WIDE_ONLY = 'max-sm:hidden'
const NUMBER_CELL = 'table-num'
const WIDE_NUMBER_CELL = `${NUMBER_CELL} ${WIDE_ONLY}`

const TONE_CLASSES: Readonly<Record<ValueTone, string>> = {
  high: 'text-game-increase',
  low: 'text-fg-subtle'
}

const SORT_DIRECTIONS: Readonly<Record<SkillRateSort, SortDirection>> = {
  requiredLevel: 'ascending',
  coefficient: 'descending',
  perCooldown: 'descending',
  spEfficiency: 'descending'
}

const DEFAULT_SORT: SkillRateSort = 'perCooldown'

function cooldownText(cooldown: number | null): string {
  if (cooldown === null) {
    return MISSING_VALUE
  }

  return `${oneDecimal.format(cooldown)}초`
}

export function SkillRatesTable({
  rows
}: {
  rows: readonly SkillRateTableRow[]
}): React.JSX.Element {
  const [sort, setSort] = useState<SkillRateSort>(DEFAULT_SORT)
  const sorted = sortSkillRateRows(rows, sort)
  const perCooldownTiers = valueTiersOf(rows.map((row) => row.perCooldown))
  const spEfficiencyTiers = valueTiersOf(rows.map((row) => row.spEfficiency))

  function heading(label: string, column: SkillRateSort, className: string): React.JSX.Element {
    function handleSort(): void {
      setSort(column)
    }

    return (
      <SortableHeading
        label={label}
        direction={SORT_DIRECTIONS[column]}
        sorted={sort === column}
        onSort={handleSort}
        className={className}
      />
    )
  }

  return (
    <div className="table-scroll">
      <table className="table table-fixed table-wide max-sm:min-w-0">
        <colgroup>
          <col />
          <col className={`w-[104px] ${WIDE_ONLY}`} />
          <col className={`w-[96px] ${WIDE_ONLY}`} />
          <col className={`w-[128px] ${WIDE_ONLY}`} />
          <col className={`w-[88px] ${WIDE_ONLY}`} />
          <col className="w-[104px] max-sm:w-[88px]" />
          <col className={`w-[88px] ${WIDE_ONLY}`} />
          <col className="w-[96px] max-sm:w-[88px]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">스킬</th>
            {heading('습득 레벨', 'requiredLevel', WIDE_NUMBER_CELL)}
            <th scope="col" className={WIDE_NUMBER_CELL}>
              스킬 레벨
            </th>
            {heading('계수', 'coefficient', WIDE_NUMBER_CELL)}
            <th scope="col" className={WIDE_NUMBER_CELL}>
              쿨타임
            </th>
            {heading('퍼쿨', 'perCooldown', NUMBER_CELL)}
            <th scope="col" className={WIDE_NUMBER_CELL}>
              SP 소모
            </th>
            {heading('SP 효율', 'spEfficiency', NUMBER_CELL)}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.skillId}>
              <td className="py-0">
                <SkillName row={row} />
              </td>
              <td className={WIDE_NUMBER_CELL}>{row.requiredLevel}</td>
              <td className={WIDE_NUMBER_CELL}>
                <SkillLevel learnedLevel={row.learnedLevel} level={row.level} />
              </td>
              <td className={WIDE_NUMBER_CELL}>{`${integer.format(row.coefficient)}%`}</td>
              <NumberCell
                text={row.cooldown !== null ? cooldownText(row.cooldown) : null}
                className={WIDE_ONLY}
              />
              <NumberCell
                text={row.perCooldown !== null ? integer.format(row.perCooldown) : null}
                tone={valueToneOf(row.perCooldown, perCooldownTiers)}
              />
              <NumberCell
                text={row.spSpent !== null ? integer.format(row.spSpent) : null}
                className={WIDE_ONLY}
              />
              <NumberCell
                text={row.spEfficiency !== null ? oneDecimal.format(row.spEfficiency) : null}
                tone={valueToneOf(row.spEfficiency, spEfficiencyTiers)}
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SkillName({ row }: { row: SkillRateTableRow }): React.JSX.Element {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {row.icon !== null ? (
        <span className="shrink-0">
          <SkillSprite icon={row.icon} label={row.name} />
        </span>
      ) : (
        <span aria-hidden="true" className="block size-game-icon shrink-0" />
      )}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="min-w-0 truncate">{row.name}</span>
        <span className="flex min-w-0 items-center gap-2 text-xs text-fg-subtle sm:hidden">
          <span className="num">{`Lv ${row.level}`}</span>
          <span className="num">{cooldownText(row.cooldown)}</span>
        </span>
      </span>
    </div>
  )
}

function SkillLevel({
  learnedLevel,
  level
}: {
  learnedLevel: number
  level: number
}): React.JSX.Element {
  if (learnedLevel === level) {
    return <>{level}</>
  }

  return (
    <>
      <span className="text-fg-muted">{learnedLevel}</span>{' '}
      <span className="text-fg-subtle">→</span> {level}
    </>
  )
}

function NumberCell({
  text,
  tone = null,
  className = ''
}: {
  text: string | null
  tone?: ValueTone | null
  className?: string
}): React.JSX.Element {
  if (text === null) {
    return <td className={`${NUMBER_CELL} text-fg-subtle ${className}`}>{MISSING_VALUE}</td>
  }

  return (
    <td className={`${NUMBER_CELL} ${tone !== null ? TONE_CLASSES[tone] : ''} ${className}`}>
      {text}
    </td>
  )
}
