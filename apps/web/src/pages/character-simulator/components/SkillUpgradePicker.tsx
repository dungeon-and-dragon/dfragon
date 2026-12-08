import { SkillSprite, type UpgradeType } from '#entities/catalog'
import {
  SkillUpgradeBranches,
  UPGRADE_ROW,
  UPGRADE_ROW_BODY,
  UPGRADE_ROWS
} from '#widgets/skill-window'
import type { SkillDescriptions } from '#pages/character-simulator/api/useSkillDescriptions'
import {
  isUpgradeBlocked,
  type SimulatorSkillUpgrades,
  type SimulatorUpgradeRow,
  type UpgradeKind,
  upgradeRowOf
} from '#pages/character-simulator/model/simulator-skill-upgrades'
import { SkillDescriptionHover } from './SkillDescriptionTooltip'

const UPGRADE_KINDS = [
  { kind: 'evolution', label: '스킬 개화' },
  { kind: 'enhancement', label: '스킬 강화' }
] as const satisfies readonly { kind: UpgradeKind; label: string }[]

export type SkillUpgradePicker = Readonly<{
  upgrades: SimulatorSkillUpgrades
  levelOf: (skillId: number) => number
  onPick: (kind: UpgradeKind, row: SimulatorUpgradeRow, type: UpgradeType) => void
}>

function UpgradeCount({
  upgrades,
  kind
}: {
  upgrades: SimulatorSkillUpgrades
  kind: UpgradeKind
}): React.JSX.Element {
  const { count, limit } = upgrades[kind]

  return <span className="num text-sm text-fg-subtle">{`${count} / ${limit}`}</span>
}

function PickableBranches({
  picker,
  kind,
  row
}: {
  picker: SkillUpgradePicker
  kind: UpgradeKind
  row: SimulatorUpgradeRow
}): React.JSX.Element {
  const { upgrades, levelOf, onPick } = picker
  const blocked = isUpgradeBlocked(upgrades[kind], row, levelOf(row.skillId))

  function handlePick(type: UpgradeType): void {
    onPick(kind, row, type)
  }

  return (
    <SkillUpgradeBranches
      kind={kind}
      row={row}
      marks={upgrades.marks}
      pick={{ blocked, onPick: handlePick }}
    />
  )
}

export function SkillUpgradeFields({
  picker,
  skillName
}: {
  picker: SkillUpgradePicker
  skillName: string
}): React.JSX.Element {
  return (
    <>
      {UPGRADE_KINDS.map(({ kind, label }) => {
        const row = upgradeRowOf(picker.upgrades[kind], skillName)

        if (row === undefined) {
          return null
        }

        return (
          <div key={kind} role="group" aria-label={label} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-fg-muted">{label}</span>
              <UpgradeCount upgrades={picker.upgrades} kind={kind} />
            </div>
            <PickableBranches picker={picker} kind={kind} row={row} />
          </div>
        )
      })}
    </>
  )
}

// 강화할 수 있는 스킬은 전직마다 스무 개 가까이 되어, 고른 스킬과 이번에 지운 스킬만 둔다. 나머지는 스킬 창에서 골라 강화한다.
function isListed(kind: UpgradeKind, { picked, original }: SimulatorUpgradeRow): boolean {
  return kind === 'evolution' || picked !== null || original !== null
}

export function SkillUpgradeLists({
  picker,
  finalLevelOf,
  descriptions
}: {
  picker: SkillUpgradePicker
  finalLevelOf: (row: SimulatorUpgradeRow) => number
  descriptions: SkillDescriptions
}): React.JSX.Element {
  return (
    <>
      {UPGRADE_KINDS.map(({ kind, label }) => {
        const { rows } = picker.upgrades[kind]

        if (rows.length === 0) {
          return null
        }

        return (
          <section key={kind} aria-label={label} className="border-t border-line">
            <div className="section-title justify-between bg-surface">
              <h2>{label}</h2>
              <UpgradeCount upgrades={picker.upgrades} kind={kind} />
            </div>
            <ul className={UPGRADE_ROWS}>
              {rows
                .filter((row) => isListed(kind, row))
                .map((row) => (
                  <li key={row.skillId} className={UPGRADE_ROW}>
                    <SkillDescriptionHover
                      name={row.name}
                      level={finalLevelOf(row)}
                      descriptions={descriptions}
                    >
                      <SkillSprite icon={row.icon} dim={row.picked === null} />
                    </SkillDescriptionHover>
                    <div className={UPGRADE_ROW_BODY}>
                      <span className="col-span-2 text-sm font-medium">{row.name}</span>
                      <PickableBranches picker={picker} kind={kind} row={row} />
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
