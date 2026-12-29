import {
  ChipGroup,
  Collapsible,
  DataTable,
  MotionChevron,
  type TableColumn,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { useId, useMemo, useState } from 'react'
import {
  EVOLUTION_NUMERALS,
  learnableSkillOf,
  SkillSprite,
  type UpgradeType,
  useSkillWindowCatalog
} from '#entities/catalog'
import type { CharacterDetailView } from '#entities/character'
import michaela from '#shared/assets/season-raid-backgrounds/season-11.webp'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import { ENHANCEMENT_LABELS, SkillIconMarks } from '#widgets/skill-window'
import type { SimulationQueryResult } from '#pages/character-simulator/api/simulation-query'
import type {
  BossDamage,
  SkillRates,
  SkillRatesSimulation
} from '#pages/character-simulator/api/useSkillRatesSimulation'
import {
  type SimulatorSkillUpgrades,
  type SimulatorUpgradeRow,
  upgradeRowOf
} from '#pages/character-simulator/model/simulator-skill-upgrades'
import {
  type SkillRateSort,
  type SkillRateTableRow,
  skillRateTableRowsOf,
  type ValueTone,
  valueTiersOf,
  valueToneOf
} from '#pages/character-simulator/model/skill-rate-rows'
import { SkillDescriptionContent, SkillIconHover } from './SkillDescriptionTooltip'
import { SkillRateReceipt } from './SkillRateReceipt'
import {
  changeTone,
  changeText,
  damageText,
  hpShareText,
  integer,
  oneDecimal,
  seconds
} from './skill-rate-format'

const NUMBER_CELL = 'table-num'
const NOTE = 'state'

const TONE_CLASSES: Readonly<Record<ValueTone, string>> = {
  high: 'text-game-increase',
  low: 'text-fg-subtle'
}

const METRICS = [
  { value: 'rate', label: '스킬 퍼쿨' },
  { value: 'boss', label: '보스 데미지' }
] as const
type Metric = (typeof METRICS)[number]['value']

const DEFAULT_SORT: SkillRateSort = 'perCooldown'
const SORT_DIRECTION: SortDirection = 'descending'

type Character = CharacterDetailView['character']

type SkillRatesResult = SimulationQueryResult<SkillRatesSimulation | null>

// 쿨타임이 없으면 퍼쿨도 없어 그 스킬의 값은 계수뿐이므로 쿨타임 자리에 계수를 보인다.
function cooldownOrCoefficient({ cooldown, coefficient, part, split }: SkillRateTableRow): string {
  if (part && (split || part.kind !== 'cast')) {
    const time = part.seconds !== null ? `${seconds.format(part.seconds)}초` : ''
    if (part.kind === 'automatic') {
      return `자동 공격 ${time}`
    }

    if (part.kind === 'interval') {
      return `기준 시간 ${time}`
    }

    if (time) {
      return `사용 1회 (쿨 ${time})`
    }

    return '사용 1회'
  }

  if (cooldown === null) {
    return `${integer.format(coefficient)}%`
  }

  return `${seconds.format(cooldown)}초`
}

export function SkillRatesPanel({
  character,
  upgrades,
  result
}: {
  character: Character
  upgrades: SimulatorSkillUpgrades | null
  result: SkillRatesResult
}): React.JSX.Element {
  const headingId = useId()
  const [metric, setMetric] = useState<Metric>('rate')
  const calculating = result.status === 'success' && result.calculating
  const skillRates = result.status === 'success' ? result.data : null
  const shown = skillRates !== null ? (skillRates.simulated ?? skillRates.baseline) : null
  const weapon = shown !== null ? shown.weapon : null
  const available = Boolean(skillRates?.baseline?.bossDamage || skillRates?.simulated?.bossDamage)

  return (
    <section aria-labelledby={headingId} aria-busy={calculating || undefined} className="min-w-0">
      <div className="section-title sticky top-0 z-raised justify-between rounded-t-panel bg-canvas">
        {available ? (
          <>
            <h2 id={headingId} className="sr-only">
              스킬 분석
            </h2>
            <SegmentedChips>
              <ChipGroup
                aria-label="표 선택"
                items={METRICS}
                value={metric}
                onValueChange={setMetric}
              />
            </SegmentedChips>
          </>
        ) : (
          <h2 id={headingId}>스킬 퍼쿨</h2>
        )}
        {weapon !== null && <span className="truncate text-sm text-fg-muted">{weapon}</span>}
      </div>
      <PanelBody
        metric={available ? metric : 'rate'}
        character={character}
        upgrades={upgrades}
        result={result}
      />
    </section>
  )
}

function PanelBody({
  metric,
  character,
  upgrades,
  result
}: {
  metric: Metric
  character: Character
  upgrades: SimulatorSkillUpgrades | null
  result: SkillRatesResult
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
    case 'success': {
      if (result.data === null) {
        return <p className={NOTE}>퍼쿨 표가 없는 전직입니다.</p>
      }

      const { baseline, simulated } = result.data
      const rates = simulated ?? baseline
      if (rates === null) {
        return <p className={NOTE}>퍼쿨 표가 없는 전직입니다.</p>
      }

      if (metric === 'boss' && !simulated?.bossDamage) {
        return (
          <p role="alert" className={`${NOTE} state-error`}>
            보스 데미지를 계산하지 못했습니다.
          </p>
        )
      }

      return (
        <>
          {simulated === null && (
            <p role="alert" className={`${NOTE} state-error`}>
              바꾼 장비로 퍼쿨을 계산하지 못했습니다.
            </p>
          )}
          <RatesTable
            character={character}
            upgrades={upgrades}
            rates={rates}
            baseline={baseline}
            metric={metric}
          />
        </>
      )
    }
  }
}

function RatesTable({
  character,
  upgrades,
  rates,
  baseline,
  metric
}: {
  character: Character
  upgrades: SimulatorSkillUpgrades | null
  rates: SkillRates
  baseline: SkillRates | null
  metric: Metric
}): React.JSX.Element {
  const catalog = useSkillWindowCatalog(character.jobName)
  const catalogValue = catalog.status === 'success' ? catalog.value : null
  const rows = useMemo(
    () =>
      skillRateTableRowsOf(rates, baseline, (name) => {
        if (catalogValue === null) {
          return null
        }

        return learnableSkillOf(catalogValue, character, name)
      }),
    [rates, baseline, catalogValue, character]
  )
  const [sort, setSort] = useState<SkillRateSort>(DEFAULT_SORT)
  const boss = metric === 'boss' ? rates.bossDamage : null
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
        className={column === 'perCooldownChange' ? 'table-num px-2' : NUMBER_CELL}
      />
    )
  }

  const bossRows = boss ? rows.filter((row) => row.part !== null) : null
  const hasIntervals = bossRows?.some((row) => row.part && row.part.kind !== 'cast')
  const perCooldownTiers = valueTiersOf(rows.map((row) => row.perCooldown))
  const spEfficiencyTiers = valueTiersOf(rows.map((row) => row.spEfficiency))

  const columns: TableColumn<SkillRateTableRow>[] = [
    {
      id: 'skill',
      header: <th scope="col">스킬</th>,
      cell: (row) => (
        <td className="py-0 pr-0">
          <SkillName row={row} upgrades={upgrades} />
        </td>
      )
    }
  ]

  if (boss) {
    columns.push(
      {
        id: 'damage',
        col: <col className="w-[100px]" />,
        header: (
          <th scope="col" className="table-num pl-0 pr-2">
            {hasIntervals ? '데미지' : '1회 데미지'}
          </th>
        ),
        cell: ({ part }) => {
          if (part === null) {
            return null
          }

          return (
            <td className="table-num pl-0 pr-2 text-fg-muted" title={integer.format(part.damage)}>
              {damageText(part.damage)}
            </td>
          )
        }
      },
      {
        id: 'hpShare',
        col: <col className="w-[68px]" />,
        header: (
          <SortableHeading
            label="HP 대비"
            direction={SORT_DIRECTION}
            sorted
            className="table-num pl-0 pr-2"
          />
        ),
        sortValue: ({ part }) => part?.damage,
        cell: ({ part }) => {
          if (part === null) {
            return null
          }

          return <td className="table-num pl-0 pr-2">{hpShareText(part.damage, boss.maxHp)}</td>
        }
      },
      {
        id: 'damageChange',
        col: <col className="w-[68px]" />,
        header: (
          <th scope="col" className="table-num pl-0">
            변화
          </th>
        ),
        cell: (row) => <ChangeCell change={row.damageChange} spacing="pl-0" />
      }
    )
  } else {
    const cooldownHeading = heading('퍼쿨', 'perCooldown')
    const changeHeading = heading('변화', 'perCooldownChange')
    const efficiencyHeading = heading('SP 효율', 'spEfficiency')

    columns.push(
      {
        id: 'perCooldown',
        col: <col className="w-[80px]" />,
        header: cooldownHeading,
        sortValue: ({ perCooldown }) => perCooldown,
        cell: (row) => (
          <NumberCell
            text={row.perCooldown !== null ? integer.format(row.perCooldown) : null}
            className={toneClass(valueToneOf(row.perCooldown, perCooldownTiers))}
          />
        )
      },
      {
        id: 'perCooldownChange',
        col: <col className="w-[68px]" />,
        header: changeHeading,
        sortValue: ({ perCooldownChange }) => perCooldownChange,
        cell: (row) => <ChangeCell change={row.perCooldownChange} spacing="px-2" />
      },
      {
        id: 'spEfficiency',
        col: <col className="w-[68px]" />,
        header: efficiencyHeading,
        sortValue: ({ spEfficiency }) => spEfficiency,
        cell: (row) => (
          <NumberCell
            text={row.spEfficiency !== null ? oneDecimal.format(row.spEfficiency) : null}
            className={toneClass(valueToneOf(row.spEfficiency, spEfficiencyTiers))}
          />
        )
      }
    )
  }

  const table = useDataTable({
    data: bossRows ?? rows,
    columns,
    getRowId: (row) => `${row.skillId}:${row.part?.kind ?? 'rate'}`,
    sort: { id: boss ? 'hpShare' : sort, desc: true }
  })

  if (catalog.status === 'loading') {
    return (
      <div aria-busy="true" className={`${NOTE} state-pending`}>
        <LoadingLine />
        <span role="status">퍼쿨 표를 받는 중입니다.</span>
      </div>
    )
  }

  return (
    <>
      {boss && <BossSummary boss={boss} />}
      {table.rows.length === 0 ? (
        <p className={NOTE}>표시할 스킬이 없습니다.</p>
      ) : (
        <TableScroll>
          <DataTable table={table} fixed aria-label={boss ? '보스 데미지' : '스킬 퍼쿨'} />
        </TableScroll>
      )}
    </>
  )
}

function BossSummary({ boss }: { boss: BossDamage }): React.JSX.Element {
  return (
    <div className="relative flex flex-col items-start gap-1 overflow-hidden border-b border-line p-4 md:p-3">
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 w-[180px] max-[375px]:w-[144px] bg-no-repeat [mask-image:linear-gradient(90deg,transparent,black_55%)]"
        style={{
          backgroundImage: `url(${michaela})`,
          backgroundSize: '520px auto',
          backgroundPosition: '42% 14%'
        }}
      />
      <div className="relative flex items-center gap-2">
        <span className="text-xs text-fg-muted">무너진 성자 미카엘라 하드 3페이즈</span>
        <span className="badge bg-inset text-fg-muted">추정치</span>
      </div>
      <h3 className="relative m-0 text-sm font-semibold">{boss.name}</h3>
      <div className="relative flex items-baseline gap-2">
        <span className="text-xs text-fg-muted">최대 HP</span>
        <span className="num">{integer.format(boss.maxHp)}</span>
      </div>
      <Collapsible.Root className="relative max-w-full text-xs text-fg-muted data-[open]:bg-surface">
        <Collapsible.Trigger className="focus-ring flex w-full cursor-pointer items-center gap-1 text-left">
          <MotionChevron variant="tree" />
          장비점수 기준 버프, 평상시
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <p className="mt-2">최고 속성 강화, 크리티컬 확정</p>
          <p>진각, 그로기, 카운터, 빛의 성역 추가 효과 제외</p>
          <p>HP와 데미지 압축 방식은 추정값입니다.</p>
          {boss.incompleteEquipment && <p>일부 장비 스킬 옵션 제외</p>}
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  )
}

function ChangeCell({
  change,
  spacing
}: {
  change: number | null
  spacing: string
}): React.JSX.Element {
  const tone = change !== null ? changeTone(change) : ''

  return <td className={`${NUMBER_CELL} ${spacing} ${tone}`}>{changeText(change)}</td>
}

function toneClass(tone: ValueTone | null): string {
  if (tone === null) {
    return ''
  }

  return TONE_CLASSES[tone]
}

function SkillName({
  row,
  upgrades
}: {
  row: SkillRateTableRow
  upgrades: SimulatorSkillUpgrades | null
}): React.JSX.Element {
  const evolution = upgrades !== null ? upgradeRowOf(upgrades.evolution, row.name) : undefined
  const enhancement = upgrades !== null ? upgradeRowOf(upgrades.enhancement, row.name) : undefined
  const content =
    row.icon !== null && row.breakdown != null ? (
      <SkillRateReceipt row={row} icon={row.icon} breakdown={row.breakdown} />
    ) : (
      <SkillDescriptionContent name={row.name} level={row.level} />
    )

  return (
    <div className="flex min-w-0 items-center gap-2 py-2">
      {row.icon !== null ? (
        <SkillIconHover content={content}>
          <SkillSprite icon={row.icon} label={row.name} />
          {upgrades !== null && (
            <SkillIconMarks
              marks={upgrades.marks}
              evolution={evolution?.picked ?? null}
              enhancement={enhancement?.picked ?? null}
            />
          )}
        </SkillIconHover>
      ) : (
        <span aria-hidden="true" className="block size-game-icon shrink-0" />
      )}
      <span className="flex min-w-0 flex-col gap-1">
        <span data-skill-name="" className="min-w-0 break-keep whitespace-normal">
          {row.name}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-subtle">
          <span className="break-keep whitespace-normal tabular-nums">
            {cooldownOrCoefficient(row)}
          </span>
          <UpgradeChange label="개화" row={evolution} names={EVOLUTION_NUMERALS} />
          <UpgradeChange label="강화" row={enhancement} names={ENHANCEMENT_LABELS} />
        </span>
      </span>
    </div>
  )
}

function UpgradeChange({
  label,
  row,
  names
}: {
  label: string
  row: SimulatorUpgradeRow | undefined
  names: Readonly<Record<UpgradeType, string>>
}): React.JSX.Element | null {
  if (row === undefined || row.picked === row.original) {
    return null
  }

  const picked = row.picked !== null ? names[row.picked] : '해제'

  return <span className="font-medium whitespace-nowrap text-fg">{`${label} ${picked}`}</span>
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
