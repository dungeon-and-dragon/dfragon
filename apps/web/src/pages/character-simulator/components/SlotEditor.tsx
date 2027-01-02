import type { BuffSwitching } from '@dfragon/lib/buff-switching'
import type { PlatinumCategory } from '@dfragon/lib/platinum-items'
import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import type { AvatarPresetChange } from '#pages/character-simulator/model/simulator-avatar'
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
  weaponTypeOf,
  tuneLimitOf,
  variantChoiceOf
} from '#pages/character-simulator/model/simulator-draft'
import type { SimulatorOathUpgrade } from '#pages/character-simulator/model/simulator-oath-upgrade'
import type { SimulatorPlatinums } from '#pages/character-simulator/model/simulator-platinum'
import type { SimulatorTarget } from '#pages/character-simulator/model/simulator-target'
import { EquipmentPicker } from './EquipmentPicker'
import { Field, Fields } from './EditorFields'
import { PlatinumLevelSelect } from './PlatinumLevelSelect'
import {
  EnchantControl,
  EquipmentTuneControl,
  ItemControl,
  PotencyControl,
  ReinforceControl,
  ReleaseControl,
  TextChoiceControl,
  SlotItemControl
} from './SlotControls'

export type SlotEditorActions = Readonly<{
  onEquipmentSetChange: (equipmentSet: SimulatorEquipmentSet, setItemId: string) => void
  onChange: (slot: SimulatorSlot, draft: Partial<SlotDraft>) => void
  onSlotItemChange: (slotItem: SimulatorSlotItem, id: string | null) => void
  onAvatarPresetChange: (preset: AvatarPresetChange) => void
  onBuffLevelChange: (switching: BuffSwitching, level: number) => void
  onSwitchingEquipmentChange: (switching: BuffSwitching, count: number) => void
  onLegendarySwitchingChange: (switching: BuffSwitching, count: number) => void
  onOathSetChange: (setId: number) => void
  onOathSetOptionChange: (option: string) => void
  onPlatinumLevelChange: (category: PlatinumCategory, level: number | null) => void
  onOathUpgradeUnlockChange: (
    upgrade: SimulatorOathUpgrade,
    step: number,
    unlocked: boolean
  ) => void
  onOathUpgradeOptionChange: (upgrade: SimulatorOathUpgrade, step: number, option: string) => void
}>

export function SlotEditor({
  target,
  inline = false,
  redesigned = false,
  platinums,
  changes,
  actions
}: {
  target: SimulatorTarget
  inline?: boolean
  redesigned?: boolean
  platinums: SimulatorPlatinums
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
          <WeaponEditor
            redesigned={redesigned}
            inline={inline}
            slot={target.slot}
            changes={changes}
            actions={actions}
          />
        )
      }

      return (
        <EquipmentEditor
          redesigned={redesigned}
          inline={inline}
          slot={target.slot}
          changes={changes}
          actions={actions}
        />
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
  redesigned,
  slot,
  changes,
  actions
}: {
  inline: boolean
  redesigned: boolean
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

  if (redesigned) {
    return (
      <>
        <EquipmentPicker slot={slot} draft={draft} narrow={!inline} onChange={changeSlot} />
        {!inline && choice?.exalted === true && (
          <Fields>
            <Field label="정밀도">
              <PotencyControl slotLabel={slotLabel} draft={draft} onChange={changeSlot} />
            </Field>
          </Fields>
        )}
      </>
    )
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
      {!inline && draft.release !== null && (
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

function WeaponEditor({
  inline,
  redesigned,
  slot,
  changes,
  actions
}: {
  inline: boolean
  redesigned: boolean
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

  if (redesigned) {
    return (
      <>
        {slot.weaponTypes.length > 1 && (
          <div className="flex items-center gap-3 overflow-x-auto px-4 pt-4 [&_.chip-group]:flex-nowrap">
            <span className="shrink-0 text-xs font-medium text-fg-subtle">무기 종류</span>
            <SegmentedChips>
              <ChipGroup
                aria-label="무기 종류"
                items={typeOptions.map(({ id, name }) => ({ value: id, label: name }))}
                value={shownType.type}
                onValueChange={changeWeaponType}
              />
            </SegmentedChips>
          </div>
        )}
        <EquipmentPicker
          slot={{ ...slot, variants: shownType.variants }}
          draft={draft}
          narrow={!inline}
          onChange={changeSlot}
        />
      </>
    )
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
      {!inline && draft.release !== null && (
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
