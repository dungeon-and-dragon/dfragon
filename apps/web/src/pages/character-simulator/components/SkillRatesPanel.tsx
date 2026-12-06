import { findWeaponVariant } from '@dfragon/lib/equipment-variants'
import { useId, useMemo, useState } from 'react'
import { learnableSkillOf, SkillSprite, useSkillWindowCatalog } from '#entities/catalog'
import type { CharacterDetailView } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import {
  type SkillRateRow,
  type SkillRates,
  type SkillRatesSimulation,
  useSkillRatesSimulation
} from '#pages/character-simulator/api/useSkillRatesSimulation'
import {
  type SkillRateSort,
  type SkillRateTableRow,
  skillRateTableRowsOf,
  sortSkillRateRows,
  type ValueTone,
  valueTiersOf,
  valueToneOf
} from '#pages/character-simulator/model/skill-rate-rows'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'

const integer = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('ko-KR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})
const signedPercent = new Intl.NumberFormat('ko-KR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})

const NUMBER_CELL = 'table-num'
const NOTE = 'state'

const TONE_CLASSES: Readonly<Record<ValueTone, string>> = {
  high: 'text-game-increase',
  low: 'text-fg-subtle'
}

const DEFAULT_SORT: SkillRateSort = 'perCooldown'
const SORT_DIRECTION: SortDirection = 'descending'
const WEAPON_SLOT_ID = 'WEAPON'

type Character = CharacterDetailView['character']

function changesWeaponType(detail: CharacterDetailView, body: SimulationBody): boolean {
  const worn = detail.equipment.equipment.find(({ slotId }) => slotId === WEAPON_SLOT_ID)
  const variantId =
    body.equipment.find(({ slotId }) => slotId === WEAPON_SLOT_ID)?.variantId ?? null

  if (worn?.itemTypeDetail == null || variantId === null) {
    return false
  }

  const chosen = findWeaponVariant(variantId)

  return chosen !== null && chosen.itemTypeDetail !== worn.itemTypeDetail
}

// 쿨타임이 없으면 퍼쿨도 없어 그 스킬의 값은 계수뿐이므로 쿨타임 자리에 계수를 보인다.
function cooldownOrCoefficient({ cooldown, coefficient }: SkillRateTableRow): string {
  if (cooldown === null) {
    return `${integer.format(coefficient)}%`
  }

  return `${oneDecimal.format(cooldown)}초`
}

function changeTone(change: number): string {
  if (change > 0) {
    return 'text-fg-success'
  }

  if (change < 0) {
    return 'text-fg-danger'
  }

  return 'text-fg-muted'
}

export function SkillRatesPanel({
  detail,
  body
}: {
  detail: CharacterDetailView
  body: SimulationBody
}): React.JSX.Element {
  const { character } = detail
  const identity = { serverId: character.serverId, characterId: character.characterId }
  const result = useSkillRatesSimulation(identity, body)
  const headingId = useId()
  const calculating = result.status === 'success' && result.calculating
  const skillRates = result.status === 'success' ? result.data : null
  const shown = skillRates !== null ? (skillRates.simulated ?? skillRates.baseline) : null
  const weapon = shown !== null ? shown.weapon : null

  return (
    <section aria-labelledby={headingId} aria-busy={calculating || undefined} className="min-w-0">
      <div className="section-title justify-between bg-surface">
        <h2 id={headingId}>스킬 퍼쿨</h2>
        <div className="flex min-w-0 items-center gap-2">
          {calculating && <LoadingLine short />}
          {weapon !== null && <span className="truncate text-sm text-fg-muted">{weapon}</span>}
        </div>
      </div>
      {changesWeaponType(detail, body) && (
        <p className="px-4 py-3 text-sm text-fg-muted">
          무기 종류를 바꾸면 지금 배운 스킬 그대로 계산합니다. 새 무기 종류의 마스터리를 배우지
          않았으면 그 효과는 빠집니다.
        </p>
      )}
      <PanelBody character={character} result={result} />
    </section>
  )
}

function PanelBody({
  character,
  result
}: {
  character: Character
  result: ReturnType<typeof useSkillRatesSimulation>
}): React.JSX.Element {
  switch (result.status) {
    case 'loading':
      return (
        <div aria-busy="true" className={`${NOTE} state-pending`}>
          <LoadingLine />
          <span role="status">퍼쿨 표를 받는 중입니다.</span>
        </div>
      )
    case 'error':
      return (
        <p role="alert" className={`${NOTE} state-error`}>
          퍼쿨 표를 받지 못했습니다.
        </p>
      )
    case 'success':
      if (result.data === null) {
        return <p className={NOTE}>퍼쿨 표가 없는 전직입니다.</p>
      }

      return <SimulatedRates character={character} skillRates={result.data} />
  }
}

function SimulatedRates({
  character,
  skillRates
}: {
  character: Character
  skillRates: SkillRatesSimulation
}): React.JSX.Element {
  const { baseline, simulated } = skillRates

  if (simulated !== null) {
    const baselineRows = baseline !== null ? baseline.rows : []

    return <RatesTable character={character} rates={simulated} baselineRows={baselineRows} />
  }

  if (baseline === null) {
    return <p className={NOTE}>퍼쿨 표가 없는 전직입니다.</p>
  }

  return (
    <>
      <p role="alert" className={`${NOTE} state-error`}>
        바꾼 장비로 퍼쿨을 계산하지 못했습니다.
      </p>
      <RatesTable character={character} rates={baseline} baselineRows={baseline.rows} />
    </>
  )
}

// 스킬 아이콘과 레벨별 SP는 스킬 탭 데이터 묶음에서 온다. 묶음을 받지 못하면 아이콘과 SP 효율 칸만 비우고 표는 보인다.
// 지금 표에 없는 스킬은 변화 칸이 비어 있다.
function RatesTable({
  character,
  rates,
  baselineRows
}: {
  character: Character
  rates: SkillRates
  baselineRows: readonly SkillRateRow[]
}): React.JSX.Element {
  const catalog = useSkillWindowCatalog(character.jobName)
  const catalogValue = catalog.status === 'success' ? catalog.value : null
  const rows = useMemo(
    () =>
      skillRateTableRowsOf(rates.rows, baselineRows, (name) => {
        if (catalogValue === null) {
          return null
        }

        return learnableSkillOf(catalogValue, character, name)
      }),
    [rates.rows, baselineRows, catalogValue, character]
  )
  const [sort, setSort] = useState<SkillRateSort>(DEFAULT_SORT)
  const sorted = sortSkillRateRows(rows, sort)
  const perCooldownTiers = valueTiersOf(rows.map((row) => row.perCooldown))
  const spEfficiencyTiers = valueTiersOf(rows.map((row) => row.spEfficiency))

  function heading(label: string, column: SkillRateSort): React.JSX.Element {
    function handleSort(): void {
      setSort(column)
    }

    return (
      <SortableHeading
        label={label}
        direction={SORT_DIRECTION}
        sorted={sort === column}
        onSort={handleSort}
        className={NUMBER_CELL}
      />
    )
  }

  if (catalog.status === 'loading') {
    return (
      <div aria-busy="true" className={`${NOTE} state-pending`}>
        <LoadingLine />
        <span role="status">퍼쿨 표를 받는 중입니다.</span>
      </div>
    )
  }

  return (
    <div className="table-scroll">
      <table className="table table-fixed">
        <colgroup>
          <col />
          <col className="w-[88px]" />
          <col className="w-[88px]" />
          <col className="w-[72px]" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">스킬</th>
            {heading('퍼쿨', 'perCooldown')}
            {heading('변화', 'perCooldownChange')}
            {heading('SP 효율', 'spEfficiency')}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.skillId}>
              <td className="py-0">
                <SkillName row={row} />
              </td>
              <NumberCell
                text={row.perCooldown !== null ? integer.format(row.perCooldown) : null}
                className={toneClass(valueToneOf(row.perCooldown, perCooldownTiers))}
              />
              <NumberCell
                text={
                  row.perCooldownChange !== null
                    ? signedPercent.format(row.perCooldownChange)
                    : null
                }
                className={row.perCooldownChange !== null ? changeTone(row.perCooldownChange) : ''}
              />
              <NumberCell
                text={row.spEfficiency !== null ? oneDecimal.format(row.spEfficiency) : null}
                className={toneClass(valueToneOf(row.spEfficiency, spEfficiencyTiers))}
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function toneClass(tone: ValueTone | null): string {
  if (tone === null) {
    return ''
  }

  return TONE_CLASSES[tone]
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
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-subtle">
          <span className="num">{`Lv ${row.level}`}</span>
          <span className="num">{cooldownOrCoefficient(row)}</span>
        </span>
      </span>
    </div>
  )
}

function NumberCell({
  text,
  className
}: {
  text: string | null
  className: string
}): React.JSX.Element {
  if (text === null) {
    return <td className={`${NUMBER_CELL} text-fg-subtle`}>{MISSING_VALUE}</td>
  }

  return <td className={`${NUMBER_CELL} ${className}`}>{text}</td>
}
