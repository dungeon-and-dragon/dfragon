import { formatNumber } from '@dfragon/lib/number-format'
import { type BuffSwitching, selectableBuffLevels } from '@dfragon/lib/buff-switching'
import type { PlatinumCategory } from '@dfragon/lib/platinum-items'
import { Checkbox, NumberField } from '@dfragon/ui'
import { useState } from 'react'
import {
  type AvatarPresetChange,
  avatarPresetNameOf,
  BEST_AVATAR_PRESET
} from '#pages/character-simulator/model/simulator-avatar'
import {
  closestWeaponOf,
  draftOf,
  equipmentSetIdOf,
  type SimulatorChanges,
  type SimulatorEquipmentSet,
  type SimulatorSlot,
  type SimulatorSlotItem,
  type SlotDraft,
  selectableEquipmentSetsOf,
  slotItemChoiceOf,
  type WeaponTypeChoice,
  tuneLimitOf,
  variantChoiceOf
} from '#pages/character-simulator/model/simulator-draft'
import {
  type CrystalDraft,
  crystalChoicesOf,
  crystalDraftOf,
  crystalTuneLimitOf,
  oathBodyChoiceIdOf,
  type OathChoice,
  type SimulatorOath,
  type SimulatorOathBody,
  type SimulatorOathCrystal
} from '#pages/character-simulator/model/simulator-oath'
import type { SimulatorOathOption } from '#pages/character-simulator/model/simulator-oath-option'
import {
  type SimulatorOathUpgrade,
  upgradeOf
} from '#pages/character-simulator/model/simulator-oath-upgrade'
import type {
  SimulatorPlatinum,
  SimulatorPlatinums
} from '#pages/character-simulator/model/simulator-platinum'
import {
  buffLevelOf,
  SWITCHING_EQUIPMENT_COPY,
  switchingEquipmentOf
} from '#pages/character-simulator/model/simulator-switching'
import type { SimulatorTarget } from '#pages/character-simulator/model/simulator-target'
import { useOathIconOf } from '#pages/character-simulator/model/useOathIconOf'
import { Field, Fields } from './EditorFields'
import { PlatinumLevelSelect } from './PlatinumLevelSelect'
import {
  EnchantControl,
  EquipmentTuneControl,
  ItemControl,
  OathItemControl,
  PotencyControl,
  ReinforceControl,
  ReleaseControl,
  TextChoiceControl,
  TextControl,
  SlotItemControl
} from './SlotControls'
import { TuneSelect } from './TuneSelect'

export type SlotEditorActions = Readonly<{
  onEquipmentSetChange: (equipmentSet: SimulatorEquipmentSet, setItemId: string) => void
  onChange: (slot: SimulatorSlot, draft: Partial<SlotDraft>) => void
  onSlotItemChange: (slotItem: SimulatorSlotItem, id: string | null) => void
  onAvatarPresetChange: (preset: AvatarPresetChange) => void
  onBuffLevelChange: (switching: BuffSwitching, level: number) => void
  onSwitchingEquipmentChange: (switching: BuffSwitching, count: number) => void
  onOathSetChange: (setId: number) => void
  onOathSetOptionChange: (option: string) => void
  onPlatinumLevelChange: (category: PlatinumCategory, level: number | null) => void
  onOathBodyChange: (body: SimulatorOathBody, id: string) => void
  onOathUpgradeUnlockChange: (
    upgrade: SimulatorOathUpgrade,
    step: number,
    unlocked: boolean
  ) => void
  onOathUpgradeOptionChange: (upgrade: SimulatorOathUpgrade, step: number, option: string) => void
  onCrystalChange: (crystal: SimulatorOathCrystal, draft: Partial<CrystalDraft>) => void
}>

export function SlotEditor({
  target,
  inline = false,
  oath,
  oathOption,
  platinums,
  upgradeOptionsShown,
  changes,
  actions
}: {
  target: SimulatorTarget
  inline?: boolean
  oath: SimulatorOath
  oathOption: SimulatorOathOption | null
  platinums: SimulatorPlatinums
  upgradeOptionsShown: boolean
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  switch (target.kind) {
    case 'equipmentSet':
      return (
        <EquipmentSetEditor
          equipmentSet={target.equipmentSet}
          changes={changes}
          actions={actions}
        />
      )
    case 'equipment':
      if (target.slot.weaponTypes.length > 0) {
        return (
          <WeaponEditor inline={inline} slot={target.slot} changes={changes} actions={actions} />
        )
      }

      return (
        <EquipmentEditor inline={inline} slot={target.slot} changes={changes} actions={actions} />
      )
    case 'slotItem':
      return (
        <SlotItemEditor
          slotItem={target.slotItem}
          platinums={platinums}
          changes={changes}
          actions={actions}
        />
      )
    case 'avatar':
      return (
        <AvatarEditor weaponAvatar={platinums.weaponAvatar} changes={changes} actions={actions} />
      )
    case 'switching':
      return <SwitchingEditor switching={target.switching} changes={changes} actions={actions} />
    case 'oathSet':
      return <OathSetEditor oath={target.oath} oathOption={oathOption} actions={actions} />
    case 'oathBody':
      return <OathBodyEditor body={target.body} changes={changes} actions={actions} />
    case 'oathUpgrade':
      return (
        <OathUpgradeEditor
          upgrade={target.upgrade}
          optionsShown={upgradeOptionsShown}
          changes={changes}
          actions={actions}
        />
      )
    case 'crystal':
      return (
        <CrystalEditor
          crystal={target.crystal}
          choices={crystalChoicesOf(oath, target.crystal, changes.oath)}
          changes={changes}
          actions={actions}
        />
      )
  }
}

function EquipmentSetEditor({
  equipmentSet,
  changes,
  actions
}: {
  equipmentSet: SimulatorEquipmentSet
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const options = selectableEquipmentSetsOf(equipmentSet).map(({ setItemId, setItemName }) => ({
    id: setItemId,
    name: setItemName
  }))

  function changeSet(setItemId: string): void {
    actions.onEquipmentSetChange(equipmentSet, setItemId)
  }

  return (
    <Fields>
      <Field label="세트">
        <TextChoiceControl
          label="장비 세트"
          value={equipmentSetIdOf(equipmentSet, changes) ?? ''}
          options={options}
          onChange={changeSet}
        />
      </Field>
    </Fields>
  )
}

function EquipmentEditor({
  inline,
  slot,
  changes,
  actions
}: {
  inline: boolean
  slot: SimulatorSlot
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const slotLabel = slot.slotName ?? slot.slotId
  const draft = draftOf(slot, changes)
  const choice = variantChoiceOf(slot, draft.variantId)
  const tuneLimit = tuneLimitOf(slot, draft.variantId)

  function changeSlot(next: Partial<SlotDraft>): void {
    actions.onChange(slot, next)
  }

  return (
    <Fields>
      <Field label="장비">
        <ItemControl slot={slot} slotLabel={slotLabel} draft={draft} onChange={changeSlot} />
      </Field>
      {!inline && tuneLimit > 0 && (
        <Field label="조율">
          <EquipmentTuneControl
            slotLabel={slotLabel}
            maxTune={tuneLimit}
            draft={draft}
            onChange={changeSlot}
          />
        </Field>
      )}
      {choice?.exalted === true && (
        <Field label="정밀도">
          <PotencyControl slotLabel={slotLabel} draft={draft} onChange={changeSlot} />
        </Field>
      )}
      {draft.release !== null && (
        <Field label="해방">
          <ReleaseControl slotLabel={slotLabel} draft={draft} onChange={changeSlot} />
        </Field>
      )}
      {(!slot.empty || choice !== undefined) && (
        <ReinforceFields
          inline={inline}
          slot={slot}
          slotLabel={slotLabel}
          draft={draft}
          onChange={changeSlot}
        />
      )}
    </Fields>
  )
}

function ReinforceFields({
  inline,
  slot,
  slotLabel,
  draft,
  onChange
}: {
  inline: boolean
  slot: SimulatorSlot
  slotLabel: string
  draft: SlotDraft
  onChange: (next: Partial<SlotDraft>) => void
}): React.JSX.Element {
  return (
    <>
      {!inline && (
        <Field label="강화, 증폭">
          <ReinforceControl slot={slot} slotLabel={slotLabel} draft={draft} onChange={onChange} />
        </Field>
      )}
      <Field label="마법부여">
        <EnchantControl slot={slot} slotLabel={slotLabel} draft={draft} onChange={onChange} />
      </Field>
    </>
  )
}

function weaponTypeOf(
  weaponTypes: readonly WeaponTypeChoice[],
  variantId: string | null
): WeaponTypeChoice | undefined {
  return weaponTypes.find(({ variants }) => variants.some(({ id }) => id === variantId))
}

function WeaponEditor({
  inline,
  slot,
  changes,
  actions
}: {
  inline: boolean
  slot: SimulatorSlot
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const slotLabel = slot.slotName ?? slot.slotId
  const draft = draftOf(slot, changes)
  // 고른 무기가 선택지에 없을 때(비어 있음, 선택지에 없는 착용 무기) 마지막으로 고른 종류의 선택지를 보인다.
  const [pickedType, setPickedType] = useState<string | null>(null)
  const changed = changes.equipment[slot.slotId] !== undefined
  const [wasChanged, setWasChanged] = useState(changed)

  // 낀 무기를 초기화하거나 착용 무기로 돌아오면 고른 종류도 착용 종류로 돌린다.
  if (wasChanged !== changed) {
    setWasChanged(changed)

    if (!changed && !slot.empty) {
      setPickedType(null)
    }
  }

  const draftType = weaponTypeOf(slot.weaponTypes, draft.variantId)
  const shownType =
    draftType ??
    slot.weaponTypes.find(({ type }) => type === (pickedType ?? slot.wornWeaponType)) ??
    slot.weaponTypes[0]!
  const tuneLimit = tuneLimitOf(slot, draft.variantId)
  const typeOptions = slot.weaponTypes.map(({ type }) => ({ id: type, name: type }))
  const choice = variantChoiceOf(slot, draft.variantId)

  function changeSlot(next: Partial<SlotDraft>): void {
    actions.onChange(slot, next)
  }

  function changeWeaponType(type: string): void {
    const weaponType = slot.weaponTypes.find((candidate) => candidate.type === type)

    setPickedType(type)

    if (weaponType === undefined || weaponType === draftType) {
      return
    }

    if (!slot.empty && type === slot.wornWeaponType) {
      changeSlot({ variantId: slot.wornVariantId })

      return
    }

    const closest = closestWeaponOf(slot, weaponType, draft.variantId)

    // 비어 있는 무기 줄은 옮길 무기가 없으면 앞 종류의 무기를 빼 비어 있음으로 되돌린다.
    if (closest === undefined && slot.empty) {
      changeSlot({ variantId: null })

      return
    }

    if (closest !== undefined) {
      changeSlot({ variantId: closest.id })
    }
  }

  return (
    <Fields>
      {slot.weaponTypes.length > 1 && (
        <Field label="무기 종류">
          <TextChoiceControl
            label={`${slotLabel} 종류`}
            value={shownType.type}
            options={typeOptions}
            onChange={changeWeaponType}
          />
        </Field>
      )}
      <Field label="장비">
        <ItemControl
          slot={{ ...slot, variants: shownType.variants }}
          slotLabel={slotLabel}
          draft={draft}
          onChange={changeSlot}
        />
      </Field>
      {!inline && tuneLimit > 0 && (
        <Field label="조율">
          <EquipmentTuneControl
            slotLabel={slotLabel}
            maxTune={tuneLimit}
            draft={draft}
            onChange={changeSlot}
          />
        </Field>
      )}
      {draft.release !== null && (
        <Field label="해방">
          <ReleaseControl slotLabel={slotLabel} draft={draft} onChange={changeSlot} />
        </Field>
      )}
      {(!slot.empty || choice !== undefined) && (
        <ReinforceFields
          inline={inline}
          slot={slot}
          slotLabel={slotLabel}
          draft={draft}
          onChange={changeSlot}
        />
      )}
    </Fields>
  )
}

function SlotItemEditor({
  slotItem,
  platinums,
  changes,
  actions
}: {
  slotItem: SimulatorSlotItem
  platinums: SimulatorPlatinums
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const { slotName } = slotItem
  const category = slotItem.category !== 'aura' ? slotItem.category : null
  const platinum = category !== null ? platinums[category] : null

  function changeLevel(level: number | null): void {
    if (category !== null) {
      actions.onPlatinumLevelChange(category, level)
    }
  }

  return (
    <Fields>
      <Field label="장비">
        <SlotItemControl
          slotItem={slotItem}
          chosen={slotItemChoiceOf(slotItem, changes)}
          onChange={actions.onSlotItemChange}
        />
      </Field>
      {platinum !== null && (
        <Field label="플래티넘 레벨">
          <PlatinumLevelSelect
            label={`${slotName} 플래티넘 레벨`}
            platinum={platinum}
            onChange={changeLevel}
          />
        </Field>
      )}
    </Fields>
  )
}

// 선택 버튼의 값은 문자열이라 프리셋을 고르지 않은 상태에 따로 id를 둔다.
const WORN_AVATAR = 'worn'
const WORN_AVATAR_NAME = avatarPresetNameOf(null)
const BEST_AVATAR_NAME = avatarPresetNameOf(BEST_AVATAR_PRESET)
const AVATAR_OPTIONS = [
  { id: WORN_AVATAR, name: WORN_AVATAR_NAME },
  { id: BEST_AVATAR_PRESET, name: BEST_AVATAR_NAME }
]

function AvatarEditor({
  weaponAvatar,
  changes,
  actions
}: {
  weaponAvatar: SimulatorPlatinum | null
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  function changePreset(id: string): void {
    const preset = id === BEST_AVATAR_PRESET ? BEST_AVATAR_PRESET : null
    actions.onAvatarPresetChange(preset)
  }

  function changeWeaponAvatar(level: number | null): void {
    actions.onPlatinumLevelChange('weaponAvatar', level)
  }

  return (
    <Fields>
      <Field label="아바타">
        <TextChoiceControl
          label="아바타"
          value={changes.avatarPreset ?? WORN_AVATAR}
          options={AVATAR_OPTIONS}
          onChange={changePreset}
        />
      </Field>
      {weaponAvatar !== null && (
        <Field label="레어 무기 아바타 레벨">
          <PlatinumLevelSelect
            label="레어 무기 아바타 레벨"
            platinum={weaponAvatar}
            onChange={changeWeaponAvatar}
          />
        </Field>
      )}
    </Fields>
  )
}

function SwitchingEditor({
  switching,
  changes,
  actions
}: {
  switching: BuffSwitching
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const options = selectableBuffLevels(switching).map((level) => {
    const id = String(level)
    const name = `${formatNumber(level)}레벨`

    return { id, name }
  })

  function changeLevel(id: string): void {
    actions.onBuffLevelChange(switching, Number(id))
  }

  function changeEquipment(count: number): void {
    actions.onSwitchingEquipmentChange(switching, count)
  }

  return (
    <Fields>
      <Field label={switching.skillName}>
        <TextControl
          label="스위칭 레벨"
          value={String(buffLevelOf(switching, changes.buffLevel))}
          options={options}
          onChange={changeLevel}
        />
      </Field>
      {switching.equipment !== null && (
        <Field label={SWITCHING_EQUIPMENT_COPY.label}>
          <div className="self-start">
            <NumberField
              aria-label={SWITCHING_EQUIPMENT_COPY.inputLabel}
              value={switchingEquipmentOf(switching.equipment, changes.switchingEquipment)}
              onValueChange={changeEquipment}
              min={0}
              max={switching.equipment.max}
            />
          </div>
        </Field>
      )}
    </Fields>
  )
}

function OathSetEditor({
  oath,
  oathOption,
  actions
}: {
  oath: SimulatorOath
  oathOption: SimulatorOathOption | null
  actions: SlotEditorActions
}): React.JSX.Element {
  const options = oath.sets.map(({ setId, name }) => ({ id: String(setId), name }))

  function changeSet(id: string): void {
    actions.onOathSetChange(Number(id))
  }

  return (
    <Fields>
      <Field label="세트">
        <TextChoiceControl
          label="서약 세트"
          value={String(oath.setId)}
          options={options}
          onChange={changeSet}
        />
      </Field>
      {oathOption !== null && (
        <Field label="선택지">
          <TextChoiceControl
            label="서약 세트 선택지"
            value={oathOption.value}
            options={oathOption.options.map((name) => ({ id: name, name }))}
            onChange={actions.onOathSetOptionChange}
          />
        </Field>
      )}
    </Fields>
  )
}

function OathBodyEditor({
  body,
  changes,
  actions
}: {
  body: SimulatorOathBody
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const iconOf = useOathIconOf()

  function changeBody(id: string | null): void {
    if (id !== null) {
      actions.onOathBodyChange(body, id)
    }
  }

  return (
    <Fields>
      <Field label="서약">
        <OathItemControl
          label="서약 교체"
          worn={body}
          wornListed
          choices={body.choices}
          value={oathBodyChoiceIdOf(body, changes.oath)}
          iconOf={iconOf}
          onChange={changeBody}
        />
      </Field>
    </Fields>
  )
}

function CrystalEditor({
  crystal,
  choices,
  changes,
  actions
}: {
  crystal: SimulatorOathCrystal
  choices: readonly OathChoice[]
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const number = crystal.slotNo + 1
  const draft = crystalDraftOf(crystal, changes.oath)
  const tuneLimit = crystalTuneLimitOf(crystal, draft.variantId)

  function changeVariant(variantId: string | null): void {
    actions.onCrystalChange(crystal, { variantId })
  }

  function changeTune(tune: number): void {
    actions.onCrystalChange(crystal, { tune })
  }

  return (
    <Fields>
      <Field label="결정">
        <OathItemControl
          label={`결정 ${formatNumber(number)} 교체`}
          worn={crystal}
          wornListed={crystal.wornVariantId !== null}
          choices={choices}
          value={draft.variantId}
          onChange={changeVariant}
        />
      </Field>
      {tuneLimit > 0 && (
        <Field label="조율">
          <TuneSelect
            label={`결정 ${formatNumber(number)} 조율`}
            tune={draft.tune}
            maxTune={tuneLimit}
            onChange={changeTune}
          />
        </Field>
      )}
    </Fields>
  )
}

function OathUpgradeEditor({
  upgrade,
  optionsShown,
  changes,
  actions
}: {
  upgrade: SimulatorOathUpgrade
  optionsShown: boolean
  changes: SimulatorChanges
  actions: SlotEditorActions
}): React.JSX.Element {
  const selections = upgradeOf(upgrade, changes.oath.upgrade)

  return (
    <div className="flex flex-col gap-2 p-4 md:p-3">
      {upgrade.steps.map(({ step, name, options }) => {
        const selection = selections[step - 1]
        const unlocked = selection !== undefined

        function changeUnlock(checked: boolean): void {
          actions.onOathUpgradeUnlockChange(upgrade, step, checked)
        }

        function changeOption(option: string): void {
          actions.onOathUpgradeOptionChange(upgrade, step, option)
        }

        return (
          <div key={step} className="flex min-w-0 items-center justify-between gap-4">
            <label className="flex h-control-sm min-w-0 cursor-pointer items-center gap-2">
              <Checkbox aria-label={name} checked={unlocked} onCheckedChange={changeUnlock} />
              <span className="min-w-0 truncate">{name}</span>
            </label>
            {optionsShown && unlocked && options.length > 0 && (
              <TextControl
                label={`${name} 선택지`}
                value={selection.option}
                options={options}
                onChange={changeOption}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
