import { type BuffSwitching, selectableBuffLevels } from '@dfragon/lib/buff-switching'
import { oathUpgradeSteps } from '@dfragon/lib/equipment-variants'
import { formatNumber } from '@dfragon/lib/number-format'
import { Button, ChipGroup, NumberField } from '@dfragon/ui'
import { useId } from 'react'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  avatarPresetNameOf,
  BEST_AVATAR_PRESET
} from '#pages/character-simulator/model/simulator-avatar'
import type { SimulatorChanges } from '#pages/character-simulator/model/simulator-draft'
import {
  type SimulatorOathUpgrade,
  upgradeOf
} from '#pages/character-simulator/model/simulator-oath-upgrade'
import {
  buffLevelOf,
  SWITCHING_EQUIPMENT_COPY,
  switchingEquipmentOf
} from '#pages/character-simulator/model/simulator-switching'
import {
  platinumLevelText,
  type SimulatorPlatinum
} from '#pages/character-simulator/model/simulator-platinum'
import { PlatinumLevelSelect } from './PlatinumLevelSelect'
import { TextControl } from './SlotControls'
import type { SlotEditorActions } from './SlotEditor'

type Props = {
  upgrade: SimulatorOathUpgrade | null
  upgradeOptionsShown: boolean
  weaponAvatar: SimulatorPlatinum | null
  avatarPresetAvailable: boolean
  switching: BuffSwitching | null
  changes: SimulatorChanges
  actions: SlotEditorActions
}

const AVATARS = [
  { label: avatarPresetNameOf(null), value: 'worn' },
  { label: avatarPresetNameOf(BEST_AVATAR_PRESET), value: BEST_AVATAR_PRESET }
]

function UpgradeTrack({
  upgrade,
  upgradeOptionsShown,
  changes,
  actions
}: Pick<Props, 'upgrade' | 'upgradeOptionsShown' | 'changes' | 'actions'>) {
  const heading = useId()
  const selections = upgrade ? upgradeOf(upgrade, changes.oath.upgrade) : []
  const current = selections.length
  const steps = upgrade?.steps ?? oathUpgradeSteps()
  const groups = [
    { name: '최종 데미지', steps: steps.slice(0, 4) },
    { name: '이동 속도', steps: steps.slice(4) }
  ]

  return (
    <section className="site-panel" aria-labelledby={heading}>
      <div className="section-title justify-between">
        <h2 id={heading}>{upgrade?.title ?? '묵언의 진의'}</h2>
        <span className="num text-fg-muted">
          {formatNumber(current)} / {formatNumber(steps.length)}
        </span>
      </div>
      <div className="grid grid-cols-[4fr_5fr] gap-4 p-4">
        {groups.map((group) => (
          <div key={group.name} role="group" aria-label={group.name} className="flex gap-1">
            {group.steps.map(({ step }) => {
              function select() {
                if (upgrade) {
                  const boundary = step < current ? step + 1 : step
                  actions.onOathUpgradeUnlockChange(upgrade, boundary, step > current)
                }
              }

              return (
                <button
                  key={step}
                  type="button"
                  aria-label={`진의 ${formatNumber(step)}단계`}
                  aria-pressed={step <= current}
                  disabled={!upgrade}
                  className="num focus-ring-inset min-h-control-sm flex-1 cursor-pointer rounded-control border border-line-strong bg-canvas text-fg-muted enabled:hover:border-signal aria-pressed:border-signal aria-pressed:bg-signal aria-pressed:text-on-signal aria-pressed:hover:bg-signal-hover disabled:cursor-default disabled:border-line disabled:bg-inset disabled:text-fg-subtle"
                  onClick={select}
                >
                  {formatNumber(step)}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      {upgradeOptionsShown && upgrade && current > 0 && (
        <div className="grid gap-2 px-4 pb-4">
          {upgrade.steps.map(({ step, name, options }) => {
            const selection = selections[step - 1]
            if (!selection || !options.length) {
              return null
            }
            const changeOption = (option: string) =>
              actions.onOathUpgradeOptionChange(upgrade, step, option)

            return (
              <div key={step} className="flex items-center justify-between gap-2">
                {name}
                <TextControl
                  label={`${name} 선택지`}
                  value={selection.option}
                  options={options}
                  onChange={changeOption}
                />
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function SwitchingField({
  label,
  name,
  min,
  max,
  value,
  onChange
}: {
  label: string
  name: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  const maximize = () => onChange(max)

  return (
    <div className="flex items-center gap-2">
      <span className="me-auto">{label}</span>
      <NumberField aria-label={name} min={min} max={max} value={value} onValueChange={onChange} />
      <Button size="sm" aria-label={`${name} 최대`} disabled={value === max} onClick={maximize}>
        최대
      </Button>
    </div>
  )
}

function Switching({
  switching,
  changes,
  actions
}: Pick<Props, 'changes' | 'actions'> & { switching: BuffSwitching }) {
  const heading = useId()
  const { equipment } = switching
  const levels = selectableBuffLevels(switching)
  const current = buffLevelOf(switching, changes.buffLevel)
  function changeLevel(value: number) {
    // 등록 레벨이 선택 범위 밖이면 스테퍼로 그 사이의 불가능한 값을 건너뛴다.
    const next =
      value > current
        ? levels.find((level) => level >= value)
        : levels.findLast((level) => level <= value)
    if (next !== undefined) {
      actions.onBuffLevelChange(switching, next)
    }
  }
  const changeCount = (count: number) => actions.onSwitchingEquipmentChange(switching, count)
  const changeLegendary = (count: number) => actions.onLegendarySwitchingChange(switching, count)
  const legendary = changes.legendarySwitching ?? 0

  return (
    <section className="site-panel" aria-labelledby={heading}>
      <div className="section-title justify-between">
        <h2 id={heading}>스위칭</h2>
        <span className="text-xs text-fg-muted">{switching.skillName}</span>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <SwitchingField
          label="버프 강화"
          name="스위칭 레벨"
          min={Math.min(...levels)}
          max={Math.max(...levels)}
          value={current}
          onChange={changeLevel}
        />
        {equipment && (
          <>
            <SwitchingField
              label={SWITCHING_EQUIPMENT_COPY.label}
              name={SWITCHING_EQUIPMENT_COPY.inputLabel}
              min={0}
              max={equipment.max}
              value={switchingEquipmentOf(equipment, changes.switchingEquipment)}
              onChange={changeCount}
            />
            <SwitchingField
              label={legendary > 0 ? '레전더리 짙편린 (수치 미정)' : '레전더리 짙편린'}
              name="레전더리 짙편린 부위 수"
              min={0}
              max={equipment.max}
              value={legendary}
              onChange={changeLegendary}
            />
          </>
        )}
      </div>
    </section>
  )
}

export function SecondaryControls({
  upgrade,
  upgradeOptionsShown,
  weaponAvatar,
  avatarPresetAvailable,
  switching,
  changes,
  actions
}: Props) {
  const heading = useId()
  const changeWeaponAvatar = (level: number | null) =>
    actions.onPlatinumLevelChange('weaponAvatar', level)
  const chooseAvatar = (value: string) =>
    actions.onAvatarPresetChange(value === BEST_AVATAR_PRESET ? BEST_AVATAR_PRESET : null)

  return (
    <div className="flex min-w-0 flex-col gap-(--site-panel-gap)">
      <UpgradeTrack
        upgrade={upgrade}
        upgradeOptionsShown={upgradeOptionsShown}
        changes={changes}
        actions={actions}
      />
      {avatarPresetAvailable && (
        <section className="site-panel" aria-labelledby={heading}>
          <div className="section-title">
            <h2 id={heading}>아바타</h2>
          </div>
          <div className="flex flex-col items-start gap-3 p-4 max-md:[&_.chip]:px-2">
            <SegmentedChips>
              <ChipGroup
                aria-label="아바타"
                items={AVATARS}
                value={changes.avatarPreset ?? 'worn'}
                onValueChange={chooseAvatar}
              />
            </SegmentedChips>
            {weaponAvatar && (
              <>
                <span className="label">
                  레어 무기 아바타
                  {weaponAvatar.value !== null && ` ${platinumLevelText(weaponAvatar.value)}`}
                </span>
                <PlatinumLevelSelect
                  label="레어 무기 아바타 레벨"
                  platinum={weaponAvatar}
                  onChange={changeWeaponAvatar}
                />
              </>
            )}
          </div>
        </section>
      )}
      {switching && <Switching switching={switching} changes={changes} actions={actions} />}
    </div>
  )
}
