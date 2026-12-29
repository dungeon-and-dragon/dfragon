import { formatNumber } from '@dfragon/lib/number-format'
import type { LegendItem } from '#shared/ui/chart/ChartLegend'
import type { SplitSegment } from '#shared/ui/chart/SplitBar'
import {
  OATH_UPGRADE_CHOICE_LABELS,
  type OathUpgradeChoice,
  oathUpgradeChoiceOf
} from '#entities/character'
import type { ItemStats } from '#entities/ranking'

const CHOICE_GROUPS: readonly (readonly OathUpgradeChoice[])[] = [
  ['finalDamage', 'cooldown', 'oathPoint'],
  ['speed', 'range', 'defense']
]
const CHOICE_COLORS = ['var(--color-chart-1)', 'var(--color-chart-3)', 'var(--color-chart-5)']
const STEP_ORDINALS = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']

export type OathUpgradeLegendEntry = LegendItem & Readonly<{ key: OathUpgradeChoice }>
export type OathUpgradeStepBar = Readonly<{ step: number; name: string; segments: SplitSegment[] }>
export type OathUpgradeGroup = Readonly<{
  key: string
  legend: OathUpgradeLegendEntry[]
  steps: OathUpgradeStepBar[]
}>

type OathUpgradeStepCounts = ItemStats['oathUpgrades'][number]

function stepNameOf(step: number): string {
  const ordinal = STEP_ORDINALS[step - 1]

  if (ordinal === undefined) {
    return `${formatNumber(step)}번째 진의`
  }

  return `${ordinal} 번째 진의`
}

function choiceCountsOf({ options }: OathUpgradeStepCounts): Map<OathUpgradeChoice, number> {
  const counts = new Map<OathUpgradeChoice, number>()

  for (const { name, count } of options) {
    const choice = oathUpgradeChoiceOf(name)

    if (choice !== null) {
      counts.set(choice, (counts.get(choice) ?? 0) + count)
    }
  }

  return counts
}

function groupIndexOf(counts: ReadonlyMap<OathUpgradeChoice, number>): number {
  return CHOICE_GROUPS.findIndex((choices) => choices.some((choice) => counts.has(choice)))
}

function legendOf(choices: readonly OathUpgradeChoice[]): OathUpgradeLegendEntry[] {
  return choices.map((choice, index) => ({
    key: choice,
    name: OATH_UPGRADE_CHOICE_LABELS[choice],
    color: CHOICE_COLORS[index]!,
    mark: 'block'
  }))
}

function stepBarOf(
  { step }: OathUpgradeStepCounts,
  counts: ReadonlyMap<OathUpgradeChoice, number>,
  legend: readonly OathUpgradeLegendEntry[]
): OathUpgradeStepBar {
  const segments = legend.map(({ key, name, color }) => {
    const value = counts.get(key) ?? 0

    return { key, name, value, color, textColor: 'var(--color-fg)' }
  })
  const name = stepNameOf(step)

  return { step, name, segments }
}

// 1~4단계와 5~9단계는 고를 수 있는 효과가 달라 범례를 나눠 두고, 게임에 없는 선택지만 고른 단계는 그리지 않는다.
export function oathUpgradeGroupsOf({ oathUpgrades }: ItemStats): OathUpgradeGroup[] {
  const groups: OathUpgradeGroup[] = []

  for (const stepCounts of oathUpgrades.toSorted((a, b) => a.step - b.step)) {
    const counts = choiceCountsOf(stepCounts)
    const groupIndex = groupIndexOf(counts)

    if (groupIndex === -1) {
      continue
    }

    const key = String(groupIndex)
    let group = groups.at(-1)

    if (group?.key !== key) {
      const legend = legendOf(CHOICE_GROUPS[groupIndex]!)
      group = { key, legend, steps: [] }
      groups.push(group)
    }

    group.steps.push(stepBarOf(stepCounts, counts, group.legend))
  }

  return groups
}
