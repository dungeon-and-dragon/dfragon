import { formatNumber } from '@dfragon/lib/number-format'
import { Button, ChevronDownIcon, ChipGroup, Select } from '@dfragon/ui'
import { Fragment, type ReactNode, useId, useState } from 'react'
import { ItemName, tuneNumeral } from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  draftOf,
  EMPTY_SLOT_NAME,
  enchantLabelsOf,
  hasEquipmentItem,
  legacyTuneChoices,
  equipmentSetNameOf,
  REINFORCE_LIMIT,
  resolvedItemsOf,
  equipmentSetIdOf,
  selectableEquipmentSetsOf,
  type SimulatorChanges,
  type SimulatorRow,
  type SlotDraft,
  slotItemChoiceOf,
  tuneLimitOf,
  tuneStagePatch,
  type WeaponTuneStage
} from '#pages/character-simulator/model/simulator-draft'
import { reinforceSlotsOf } from '#pages/character-simulator/model/simulator-bulk'
import type { BulkActions } from './BulkEditor'
import type { SetPointView } from '#pages/character-simulator/model/simulator-set-points'
import type { SimulatorPlatinums } from '#pages/character-simulator/model/simulator-platinum'
import type { SimulatorTarget } from '#pages/character-simulator/model/simulator-target'
import { ItemText, SetText } from './EquipmentList'
import {
  EnchantText,
  PotencyControl,
  ReinforceControl,
  ReleaseControl,
  SlotItemControl
} from './SlotControls'
import type { SlotEditorActions } from './SlotEditor'
import { MobileEquipmentIcon } from './MobileEquipmentIcon'
import { TuneSelect } from './TuneSelect'

const MODES = ['기본', '강화, 증폭', '조율'].map((value) => ({ label: value, value }))
const ROW =
  'grid grid-cols-[64px_minmax(0,1.25fr)_184px_184px_minmax(0,1fr)] items-center gap-3 border-b border-line px-3 py-2'
const SIMULATOR_ROW =
  'grid grid-cols-[56px_minmax(0,1.3fr)_172px_216px_minmax(0,1fr)] items-center gap-3 border-b border-line px-3 py-2'
const SIMULATOR_PICK =
  'focus-ring-inset flex w-full min-w-0 min-h-control-sm cursor-pointer items-center gap-2 rounded-control border border-transparent px-2 py-1 text-left transition-colors hover:border-line-strong hover:bg-canvas'
const PICK =
  'flex w-full min-w-0 items-center gap-2 rounded-control border border-transparent px-1 text-left hover:border-line-strong hover:bg-canvas focus-ring-inset cursor-pointer'
const CHANGED =
  'data-[changed=true]:bg-control data-[changed=true]:shadow-[inset_var(--spacing-1)_0_var(--color-signal)]'
type Equipment = Extract<SimulatorTarget, { kind: 'equipment' }>
type Props = {
  targets: readonly SimulatorTarget[]
  platinums: SimulatorPlatinums
  rows: readonly SimulatorRow[]
  changes: SimulatorChanges
  changed: ReadonlySet<string>
  setPoint: SetPointView | null
  narrow: boolean
  redesigned: boolean
  enchantSelected: boolean
  selectedKey: string | undefined
  editor: ReactNode
  bulkEditor: ReactNode
  onSelect: (key: string, enchant?: boolean) => void
  actions: Pick<SlotEditorActions, 'onChange' | 'onEquipmentSetChange' | 'onSlotItemChange'>
  bulkActions: BulkActions
}

function BulkControls({
  bulkActions,
  rows,
  changes,
  narrow,
  redesigned,
  modeControl
}: Pick<Props, 'bulkActions' | 'narrow' | 'redesigned' | 'rows' | 'changes'> & {
  modeControl: ReactNode
}) {
  const [value, setValue] = useState({ reinforce: 12, amplified: true })
  const reinforce = { kind: 'reinforce', ...value } as const
  const tune = { kind: 'fullTune' } as const
  const update = (patch: Partial<SlotDraft>) => setValue({ ...value, ...patch })
  const applyReinforce = () => bulkActions.onChange(reinforce)
  const applyTune = () => bulkActions.onChange(tune)
  const lowerCount = redesigned
    ? reinforceSlotsOf(rows, changes).filter(
        (slot) => draftOf(slot, changes).reinforce > value.reinforce
      ).length
    : 0

  return (
    <div
      className={
        redesigned
          ? 'flex w-full flex-wrap items-center justify-between gap-2'
          : 'ms-auto flex items-center gap-3 max-md:w-full max-md:justify-between max-md:gap-1 max-md:[&_.btn]:px-2 max-md:[&_.btn]:text-xs'
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <ReinforceControl
          selectKind={redesigned || !narrow}
          slotLabel="일괄"
          slot={{ reinforceLimit: REINFORCE_LIMIT, reinforceEditable: true }}
          draft={value}
          onChange={update}
        />
        <Button
          size="sm"
          variant="primary"
          disabled={bulkActions.statusOf(reinforce) !== 'available'}
          onClick={applyReinforce}
        >
          일괄 적용 (무기 제외)
        </Button>
        {lowerCount > 0 && (
          <span className="num text-xs text-fg-muted">{formatNumber(lowerCount)}부위 하락</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={bulkActions.statusOf(tune) !== 'available'} onClick={applyTune}>
          풀조율
        </Button>
        {modeControl}
      </div>
    </div>
  )
}

function EquipmentRow({
  target,
  item,
  resolved,
  redesigned,
  enchantSelected,
  changes,
  narrow,
  mode,
  changed,
  actions,
  onSelect,
  selectedKey
}: Pick<
  Props,
  'changes' | 'narrow' | 'redesigned' | 'enchantSelected' | 'actions' | 'onSelect' | 'selectedKey'
> & {
  target: Equipment
  item: ReactNode
  resolved: Parameters<typeof ItemText>[0]['item']
  mode: string
  changed: boolean
}) {
  const { slot, key } = target
  const label = slot.slotName ?? slot.slotId
  const draft = draftOf(slot, changes)
  const available = hasEquipmentItem(slot, draft)
  const legacy = legacyTuneChoices(slot, draft.variantId)
  const maxTune = legacy?.legacy.maxTune ?? tuneLimitOf(slot, draft.variantId)
  const stage = legacy?.completed.id === draft.variantId ? 'complete' : draft.tune
  const options = enchantLabelsOf(slot, draft.enchantId)
  const primary = options.filter((option) => option.emphasized)
  const pickEnchant = () => onSelect(key, true)
  const pickItem = () => onSelect(key)
  const changeSlot = (patch: Partial<SlotDraft>) => actions.onChange(slot, patch)
  const changeTune = (tune: WeaponTuneStage) => changeSlot(tuneStagePatch(slot, draft, tune))
  const hasPrimary = primary.length > 0
  const primaryOptions = hasPrimary ? primary : options
  const enchant = redesigned ? (
    <span className={hasPrimary ? 'text-xs text-game-enchant' : 'text-xs'}>
      {primaryOptions.map(({ label }) => label).join(', ') || '—'}
    </span>
  ) : (
    <EnchantText options={narrow ? primaryOptions : options} />
  )
  const enchantButton = (
    <button
      type="button"
      className={redesigned ? SIMULATOR_PICK : PICK}
      aria-expanded={redesigned ? key === selectedKey && enchantSelected : undefined}
      aria-label={`${label} 마법부여 선택`}
      onClick={pickEnchant}
    >
      <span className={redesigned ? 'min-w-0 truncate' : 'min-w-0 grow'}>{enchant}</span>
      {!redesigned && <ChevronDownIcon className="size-icon-sm shrink-0 text-fg-muted" />}
    </button>
  )
  const picker = (
    <button
      type="button"
      className={redesigned ? SIMULATOR_PICK : PICK}
      aria-label={`${label} 장비 선택`}
      aria-expanded={key === selectedKey && (!redesigned || !enchantSelected)}
      onClick={pickItem}
    >
      {item}
      {!redesigned && <ChevronDownIcon className="ms-auto size-icon-sm shrink-0 text-fg-muted" />}
    </button>
  )
  const reinforce = (
    <ReinforceControl
      selectKind={redesigned || !narrow}
      slot={slot}
      slotLabel={label}
      draft={draft}
      onChange={changeSlot}
    />
  )
  const tuning =
    draft.release !== null ? (
      <ReleaseControl inline={redesigned} slotLabel={label} draft={draft} onChange={changeSlot} />
    ) : (
      maxTune > 0 && (
        <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-control-sm [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
          <TuneSelect
            segmented={redesigned}
            includeZero
            label={`${label} 조율`}
            tune={draft.tune}
            maxTune={maxTune}
            onChange={changeTune}
            completion={
              legacy
                ? { selected: stage === 'complete', select: () => changeTune('complete') }
                : undefined
            }
          />
        </div>
      )
    )

  const potency = redesigned && draft.potency !== null && (
    <div className="flex items-center gap-2 text-xs text-fg-muted">
      <span>정밀도</span>
      <PotencyControl slotLabel={label} draft={draft} onChange={changeSlot} />
    </div>
  )

  if (narrow && redesigned) {
    const completed = stage === 'complete' ? '조율 완료' : null
    const growth = draft.release !== null ? `개방률 ${formatNumber(draft.release)}%` : completed
    const buttonLabel = [`${label} 장비 선택`]
    if (available) {
      buttonLabel.push(`${draft.amplified ? '증폭' : '강화'} +${formatNumber(draft.reinforce)}`)
      if (growth) {
        buttonLabel.push(growth)
      } else if (maxTune > 0) {
        buttonLabel.push(`조율 ${tuneNumeral(draft.tune) ?? '0'}`)
      }
    }

    return (
      <div className="flex flex-col border-b border-line px-3 py-2">
        <button
          type="button"
          className="focus-ring-inset flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-control border border-transparent px-1 py-1 text-left transition-colors hover:border-line-strong hover:bg-canvas"
          aria-label={buttonLabel.join(', ')}
          onClick={pickItem}
        >
          <MobileEquipmentIcon
            item={resolved}
            level={available ? draft.reinforce : 0}
            amplified={draft.amplified}
            tune={available && stage !== 'complete' && draft.release === null ? stage : 0}
          />
          <span className="flex min-w-0 grow flex-col gap-1">
            <span className="flex items-center justify-between gap-2 text-xs text-fg-muted">
              <span>{label}</span>
              {growth && <span className="num">{growth}</span>}
            </span>
            <ItemName name={resolved.itemName} rarity={resolved.rarity} weight="normal" />
          </span>
        </button>
        {available &&
          (mode === '기본' ? (
            <button
              type="button"
              className="focus-ring-inset flex w-full min-w-0 cursor-pointer items-center rounded-control border border-transparent py-1 pr-1 pl-16 text-left text-fg-muted transition-colors hover:border-line-strong hover:bg-canvas"
              aria-label={`${label} 마법부여 선택`}
              onClick={pickEnchant}
            >
              <span className="min-w-0 truncate">{enchant}</span>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1 pt-2">
              <span className="min-w-0 truncate text-xs text-fg-muted">{enchant}</span>
              {mode === '조율' ? tuning : reinforce}
            </div>
          ))}
      </div>
    )
  }

  if (narrow) {
    return (
      <div className={`border-b border-line px-3 py-2 ${CHANGED}`} data-changed={changed}>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex justify-between text-xs text-fg-muted">
            {label}
            {available && (
              <span className="num flex gap-3">
                <span>
                  {draft.amplified ? '증폭' : '강화'} +{formatNumber(draft.reinforce)}
                </span>
                {maxTune > 0 && (
                  <span>조율 {stage === 'complete' ? '완료' : (tuneNumeral(stage) ?? '0')}</span>
                )}
              </span>
            )}
          </div>
          {picker}
          {available &&
            (mode === '기본' ? (
              enchantButton
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 text-xs">{enchant}</span>
                {mode === '조율' ? tuning : reinforce}
              </div>
            ))}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`${redesigned ? SIMULATOR_ROW : `${ROW} ${CHANGED}`} hover:bg-inset`}
      data-changed={changed}
    >
      <span className="text-xs text-fg-muted">{label}</span>
      {picker}
      {available && (
        <>
          {reinforce}
          <div>
            {tuning || potency || (redesigned && <span className="text-xs text-fg-subtle">—</span>)}
          </div>
          {enchantButton}
        </>
      )}
    </div>
  )
}

export function InlineEquipment({
  targets,
  platinums,
  rows,
  changes,
  changed,
  setPoint,
  narrow,
  redesigned,
  enchantSelected,
  selectedKey,
  editor,
  bulkEditor,
  actions,
  onSelect,
  bulkActions
}: Props) {
  const heading = useId()
  const [mode, setMode] = useState('기본')
  const equipment = targets.filter((target) => target.kind === 'equipment')
  const extras = targets.filter((target) => target.kind === 'slotItem')
  const set = targets.find((target) => target.kind === 'equipmentSet')
  const resolved = resolvedItemsOf(rows, changes, redesigned ? 'item' : 'line')
  const openBulk = () => onSelect('bulk')
  function pickSet() {
    if (set) {
      onSelect(set.key)
    }
  }

  const modes = narrow && (
    <SegmentedChips>
      <ChipGroup aria-label="빠른 편집" items={MODES} value={mode} onValueChange={setMode} />
    </SegmentedChips>
  )

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <header
        className={redesigned ? 'section-title gap-2' : 'section-title justify-between gap-2'}
      >
        <h2 id={heading}>장비</h2>
        {set &&
          (redesigned ? (
            <EquipmentSetSelect
              equipmentSet={set.equipmentSet}
              changes={changes}
              setPoint={setPoint}
              onChange={actions.onEquipmentSetChange}
            />
          ) : (
            <button
              type="button"
              aria-label="장비 세트 선택"
              className="flex min-w-0 cursor-pointer items-center gap-1 text-xs focus-ring-inset"
              onClick={pickSet}
            >
              <SetText
                name={equipmentSetNameOf(set.equipmentSet, changes) ?? EMPTY_SLOT_NAME}
                setPoint={setPoint}
              />
              <ChevronDownIcon className="size-icon-sm shrink-0" />
            </button>
          ))}
        <div className={redesigned ? 'ms-auto shrink-0' : undefined}>
          <Button size="sm" aria-expanded={selectedKey === 'bulk'} onClick={openBulk}>
            일괄 변경
          </Button>
        </div>
      </header>
      {bulkEditor}
      {selectedKey === set?.key && editor}
      {narrow && !redesigned && (
        <div className="flex items-center justify-between bg-inset px-3 py-2">{modes}</div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-inset px-3 py-2">
        <BulkControls
          bulkActions={bulkActions}
          rows={rows}
          changes={changes}
          narrow={narrow}
          redesigned={redesigned}
          modeControl={redesigned ? modes : null}
        />
      </div>
      {!narrow && (
        <div className={`${redesigned ? SIMULATOR_ROW : ROW} text-xs font-medium text-fg-subtle`}>
          <span>부위</span>
          <span>장비명</span>
          <span>강화, 증폭</span>
          <span>{redesigned ? '조율, 개방률' : '조율'}</span>
          <span>마법부여</span>
        </div>
      )}
      {equipment.map((target) => {
        const { slot, key } = target
        const draft = draftOf(slot, changes)
        const face = resolved[slot.slotId] ?? slot
        const item = <ItemText item={face} potency={draft.potency} />

        return (
          <Fragment key={key}>
            <EquipmentRow
              target={target}
              item={item}
              resolved={face}
              redesigned={redesigned}
              enchantSelected={enchantSelected}
              changes={changes}
              narrow={narrow}
              mode={mode}
              selectedKey={selectedKey}
              changed={changed.has(slot.slotId)}
              onSelect={onSelect}
              actions={actions}
            />
            {selectedKey === key && editor}
          </Fragment>
        )
      })}
      <div
        className={
          redesigned ? 'grid gap-3 p-3 md:grid-cols-3' : 'grid items-start gap-4 p-3 md:grid-cols-3'
        }
      >
        {extras.map(({ slotItem, key }) => {
          const pickItem = () => onSelect(key)
          const id = slotItemChoiceOf(slotItem, changes)
          if (redesigned) {
            return (
              <div key={key} className="flex min-w-0 flex-col gap-1">
                <span className="text-xs text-fg-muted">{slotItem.slotName}</span>
                <SlotItemControl
                  asSelect
                  slotItem={slotItem}
                  chosen={id}
                  onChange={actions.onSlotItemChange}
                />
              </div>
            )
          }
          const platinum = slotItem.category === 'aura' ? null : platinums[slotItem.category]
          const chosen = slotItem.choices.find((choice) => choice.id === id)
          const item = chosen
            ? { itemId: chosen.itemId, itemName: chosen.name, rarity: chosen.rarity }
            : slotItem

          return (
            <div
              key={key}
              className={`min-w-0 ${CHANGED}`}
              data-changed={id !== null && id !== slotItem.wornChoiceId}
            >
              <div className="mb-1 text-xs text-fg-muted">{slotItem.slotName}</div>
              <button
                type="button"
                className={PICK}
                aria-label={`${slotItem.slotName} 장비 선택`}
                onClick={pickItem}
              >
                <ItemText item={item} platinumLevel={platinum?.value ?? null} />
                <ChevronDownIcon className="ms-auto size-icon-sm shrink-0 text-fg-muted" />
              </button>
            </div>
          )
        })}
      </div>
      {extras.some((target) => target.key === selectedKey) && editor}
    </section>
  )
}

function EquipmentSetSelect({
  equipmentSet,
  changes,
  setPoint,
  onChange
}: {
  equipmentSet: Parameters<SlotEditorActions['onEquipmentSetChange']>[0]
  changes: SimulatorChanges
  setPoint: SetPointView | null
  onChange: SlotEditorActions['onEquipmentSetChange']
}) {
  const options = selectableEquipmentSetsOf(equipmentSet)
  const choose = (id: string | null) => {
    if (id !== null) {
      onChange(equipmentSet, id)
    }
  }

  return (
    <div className="min-w-0 max-md:flex-1 [&_.select]:max-w-full">
      <Select.Root
        value={equipmentSetIdOf(equipmentSet, changes)}
        disabled={!options.length}
        onValueChange={choose}
      >
        <Select.Trigger aria-label="장비 세트 선택" size="sm">
          <SetText
            name={equipmentSetNameOf(equipmentSet, changes) ?? EMPTY_SLOT_NAME}
            setPoint={setPoint}
          />
        </Select.Trigger>
        <Select.Popup>
          {options.map(({ setItemId, setItemName }) => (
            <Select.Item key={setItemId} value={setItemId}>
              <Select.ItemText>{setItemName}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </div>
  )
}
