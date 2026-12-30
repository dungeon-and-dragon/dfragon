import { formatNumber } from '@dfragon/lib/number-format'
import { Button, Checkbox, ChipGroup, NumberField } from '@dfragon/ui'
import { type ComponentProps, useState } from 'react'
import { MAX_LEVEL, type Slot, type UpgradeKind } from '#entities/amplify'
import {
  type CharacterDetailView,
  enhancementKindClasses,
  ItemIcon,
  itemRarityOfGrade
} from '#entities/character'
import { BONUSES, type Bonus, type Equipment, PARTS } from './settings'

const LEVEL_FORMAT = { maximumFractionDigits: 0 }

function LevelField({
  min = 0,
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof NumberField>, 'max' | 'format'>) {
  function change(value: number) {
    if (Number.isInteger(value) && value >= min && value <= MAX_LEVEL) {
      onValueChange(value)
    }
  }

  return (
    <NumberField
      {...props}
      min={min}
      max={MAX_LEVEL}
      format={LEVEL_FORMAT}
      onValueChange={change}
    />
  )
}

export function CharacterEquipment({
  kind,
  detail,
  equipment,
  onChange
}: {
  kind: UpgradeKind
  detail: CharacterDetailView | undefined
  equipment: Equipment
  onChange: (next: Equipment) => void
}) {
  const [goal, setGoal] = useState(kind === 'amplify' ? 11 : 12)

  function applyGoal() {
    onChange(equipment.map((item) => ({ ...item, [kind]: Math.max(item.current, goal) })))
  }

  function changeTarget(index: number) {
    return (value: number) =>
      onChange(equipment.with(index, { ...equipment[index], [kind]: value }))
  }

  return (
    <section className="site-panel">
      <div className="flex items-center justify-between gap-2 p-4">
        <h2 className="m-0 truncate text-base font-semibold">
          {detail?.character.characterName ?? '내 캐릭터'}
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-fg-muted">일괄 목표</span>
          <LevelField aria-label="일괄 목표" min={0} value={goal} onValueChange={setGoal} />
          <Button size="sm" onClick={applyGoal}>
            적용
          </Button>
        </div>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>부위</th>
            <th className="table-num">현재</th>
            <th className="table-num">목표</th>
          </tr>
        </thead>
        <tbody>
          {equipment.map((item, i) => {
            const source = detail?.equipment.equipment.find((entry) => entry.slotId === item.id)
            const slot = PARTS[item.id]

            return (
              <tr key={item.id}>
                <td>
                  <span className="flex items-center gap-2">
                    <ItemIcon
                      itemId={source?.itemId ?? null}
                      rarity={itemRarityOfGrade(source?.itemRarity ?? null)}
                      size="sm"
                    />
                    <span>{slot}</span>
                  </span>
                </td>
                <td className="table-num">
                  <span className={item.currentKind && enhancementKindClasses[item.currentKind]}>
                    +{formatNumber(item.current)}
                  </span>
                </td>
                <td className="table-num">
                  <LevelField
                    aria-label={`${slot} 목표`}
                    min={item.current}
                    value={item[kind]}
                    onValueChange={changeTarget(i)}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function Stepper({
  label,
  value,
  onValueChange,
  min = 0
}: {
  label: string
  value: number
  onValueChange: (value: number) => void
  min?: number
}) {
  return (
    <div className="grid gap-2">
      <span className="field-label">{label}</span>
      <LevelField aria-label={label} min={min} value={value} onValueChange={onValueChange} />
    </div>
  )
}

export function DirectEquipment({
  state,
  onChange
}: {
  state: Slot
  onChange: (next: Slot) => void
}) {
  function changeKind(gear: Slot['gear']) {
    onChange({ ...state, gear })
  }

  function changeCurrent(current: number) {
    onChange({ ...state, current, target: Math.max(current, state.target) })
  }

  function changeGoal(target: number) {
    onChange({ ...state, target })
  }

  return (
    <section className="site-panel grid gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">장비</h2>
        <ChipGroup
          aria-label="장비"
          items={[
            { value: 'weapon', label: '무기' },
            { value: 'other', label: '방어구' }
          ]}
          value={state.gear}
          onValueChange={changeKind}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Stepper label="현재" value={state.current} onValueChange={changeCurrent} />
        <Stepper label="목표" value={state.target} min={state.current} onValueChange={changeGoal} />
      </div>
    </section>
  )
}

export function ReinforceOptions({
  selected,
  onChange
}: {
  selected: readonly Bonus[]
  onChange: (next: Bonus[]) => void
}) {
  function changeBonus(bonus: Bonus) {
    return (checked: boolean) => {
      onChange(checked ? [...selected, bonus] : selected.filter((value) => value !== bonus))
    }
  }

  return (
    <section className="site-panel grid gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">성공 확률 보정</h2>
        <strong className="num text-signal">일반 강화 +{formatNumber(selected.length)}%p</strong>
      </div>
      <div className="flex flex-wrap gap-3">
        {(Object.keys(BONUSES) as Bonus[]).map((bonus) => (
          <label key={bonus} className="flex items-center gap-1">
            <Checkbox checked={selected.includes(bonus)} onCheckedChange={changeBonus(bonus)} />
            {BONUSES[bonus]}
          </label>
        ))}
      </div>
    </section>
  )
}
