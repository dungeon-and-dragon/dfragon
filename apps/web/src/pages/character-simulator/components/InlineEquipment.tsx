import { formatNumber } from '@dfragon/lib/number-format'
import { Button, Checkbox, type CheckboxProps, ChevronDownIcon, ChipGroup } from '@dfragon/ui'
import { Fragment, type ReactNode, useId, useState } from 'react'
import { tuneNumeral } from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { ACCESSORY_SLOTS, ARMOR_SLOTS } from '#pages/character-simulator/model/simulator-bulk'
import {
  draftOf,
  EMPTY_SLOT_NAME,
  enchantLabelsOf,
  equipmentSetNameOf,
  REINFORCE_LIMIT,
  resolvedItemsOf,
  type SimulatorChanges,
  type SimulatorRow,
  type SlotDraft,
  slotItemChoiceOf,
  tuneLimitOf
} from '#pages/character-simulator/model/simulator-draft'
import {
  availableSlot,
  type useEquipmentSelection
} from '#pages/character-simulator/model/useEquipmentSelection'
import type { BulkActions } from './BulkEditor'
import type { SetPointView } from '#pages/character-simulator/model/simulator-set-points'
import type { SimulatorPlatinums } from '#pages/character-simulator/model/simulator-platinum'
import type { SimulatorTarget } from '#pages/character-simulator/model/simulator-target'
import { ItemText, SetText } from './EquipmentList'
import { EnchantText, ReinforceControl } from './SlotControls'
import type { SlotEditorActions } from './SlotEditor'
import { TuneSelect } from './TuneSelect'

const GROUPS = [
  { label: '방어구', slots: ARMOR_SLOTS },
  { label: '액세서리', slots: ACCESSORY_SLOTS },
  { label: '특수장비', slots: ['SUPPORT', 'MAGIC_STON', 'EARRING'] }
]
const MODES = ['기본', '강화, 증폭', '조율'].map((value) => ({ label: value, value }))
const ROW =
  'grid grid-cols-[24px_64px_minmax(0,1.25fr)_184px_152px_minmax(0,1fr)] items-center gap-3 border-b border-line px-3 py-2'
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
  selection: ReturnType<typeof useEquipmentSelection>
  setPoint: SetPointView | null
  narrow: boolean
  selectedKey: string | undefined
  editor: ReactNode
  bulkEditor: ReactNode
  onSelect: (key: string, enchant?: boolean) => void
  onChange: SlotEditorActions['onChange']
  bulkActions: BulkActions
}

function BulkControls({ bulkActions, narrow }: Pick<Props, 'bulkActions' | 'narrow'>) {
  const [value, setValue] = useState({ reinforce: 12, amplified: true })
  const reinforce = { kind: 'reinforce', ...value } as const
  const tune = { kind: 'fullTune' } as const
  const update = (patch: Partial<SlotDraft>) => setValue({ ...value, ...patch })
  const applyReinforce = () => bulkActions.onChange(reinforce)
  const applyTune = () => bulkActions.onChange(tune)

  return (
    <div className="ms-auto flex items-center gap-3 max-md:w-full max-md:justify-between max-md:gap-1 max-md:[&_.btn]:px-2 max-md:[&_.btn]:text-xs">
      <ReinforceControl
        selectKind={!narrow}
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
        일괄 적용
      </Button>
      <Button size="sm" disabled={bulkActions.statusOf(tune) !== 'available'} onClick={applyTune}>
        풀조율
      </Button>
    </div>
  )
}

function EquipmentRow({
  target,
  item,
  changes,
  narrow,
  mode,
  checked,
  changed,
  onCheckedChange,
  onChange,
  onSelect,
  selectedKey
}: Pick<Props, 'changes' | 'narrow' | 'onChange' | 'onSelect' | 'selectedKey'> & {
  target: Equipment
  item: ReactNode
  mode: string
  checked: boolean
  changed: boolean
  onCheckedChange: NonNullable<CheckboxProps['onCheckedChange']>
}) {
  const { slot, key } = target
  const label = slot.slotName ?? slot.slotId
  const draft = draftOf(slot, changes)
  const available = availableSlot(slot, changes)
  const maxTune = tuneLimitOf(slot, draft.variantId)
  const options = enchantLabelsOf(slot, draft.enchantId)
  const primary = options.filter((option) => option.emphasized)
  const pickEnchant = () => onSelect(key, true)
  const pickItem = () => onSelect(key)
  const changeSlot = (patch: Partial<SlotDraft>) => onChange(slot, patch)
  const changeTune = (tune: number) => changeSlot({ tune })
  const enchant = <EnchantText options={narrow && primary.length ? primary : options} />
  const enchantButton = (
    <button
      type="button"
      className={PICK}
      aria-label={`${label} 마법부여 선택`}
      onClick={pickEnchant}
    >
      <span className="min-w-0 grow">{enchant}</span>
      <ChevronDownIcon className="size-icon-sm shrink-0 text-fg-muted" />
    </button>
  )
  const picker = (
    <button
      type="button"
      className={PICK}
      aria-label={`${label} 장비 선택`}
      aria-expanded={key === selectedKey}
      onClick={pickItem}
    >
      {item}
      <ChevronDownIcon className="ms-auto size-icon-sm shrink-0 text-fg-muted" />
    </button>
  )
  const checkbox = (
    <Checkbox
      aria-label={`${label} 선택`}
      checked={checked}
      disabled={!available}
      onCheckedChange={onCheckedChange}
    />
  )
  const reinforce = (
    <ReinforceControl
      selectKind={!narrow}
      slot={slot}
      slotLabel={label}
      draft={draft}
      onChange={changeSlot}
    />
  )
  const tuning = maxTune > 0 && (
    <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-control-sm [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
      <TuneSelect
        includeZero
        label={`${label} 조율`}
        tune={draft.tune}
        maxTune={maxTune}
        onChange={changeTune}
      />
    </div>
  )

  if (narrow) {
    return (
      <div
        className={`grid grid-cols-[24px_minmax(0,1fr)] items-center gap-2 border-b border-line px-3 py-2 ${CHANGED} ${checked ? 'bg-inset' : ''}`}
        data-changed={changed}
      >
        {checkbox}
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex justify-between text-xs text-fg-muted">
            {label}
            {available && (
              <span className="num flex gap-3">
                <span>
                  {draft.amplified ? '증폭' : '강화'} +{formatNumber(draft.reinforce)}
                </span>
                {maxTune > 0 && <span>조율 {tuneNumeral(draft.tune) ?? '0'}</span>}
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
      className={`${ROW} ${CHANGED} hover:bg-inset ${checked ? 'bg-inset' : ''}`}
      data-changed={changed}
    >
      {checkbox}
      <span className="text-xs text-fg-muted">{label}</span>
      {picker}
      {available && (
        <>
          {reinforce}
          <div>{tuning}</div>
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
  selection,
  setPoint,
  narrow,
  selectedKey,
  editor,
  bulkEditor,
  onChange,
  onSelect,
  bulkActions
}: Props) {
  const heading = useId()
  const [mode, setMode] = useState('기본')
  const { equipment, available, selected, replaceSelection, selectRange } = selection
  const extras = targets.filter((target) => target.kind === 'slotItem')
  const set = targets.find((target) => target.kind === 'equipmentSet')
  const resolved = resolvedItemsOf(rows, changes)
  const toggleAll = (on: boolean) => replaceSelection(on ? available : [])
  const clear = () => replaceSelection([])
  const toggleArmor = () => replaceSelection(selected.length ? [] : ARMOR_SLOTS)
  const openBulk = () => onSelect('bulk')
  function pickSet() {
    if (set) {
      onSelect(set.key)
    }
  }

  const all = (
    <Checkbox
      aria-label="장비 전체 선택"
      disabled={!available.length}
      checked={available.length > 0 && selected.length === available.length}
      indeterminate={selected.length > 0 && selected.length < available.length}
      onCheckedChange={toggleAll}
    />
  )

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <header className="section-title justify-between gap-2">
        <h2 id={heading}>장비</h2>
        {set && (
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
        )}
        {!narrow && (
          <Button size="sm" disabled={!selected.length} onClick={openBulk}>
            일괄 변경
          </Button>
        )}
        {narrow && (
          <Button size="sm" variant="ghost" onClick={toggleArmor}>
            {selected.length ? '선택 해제' : '방어구 선택'}
          </Button>
        )}
      </header>
      {bulkEditor}
      {selectedKey === set?.key && editor}
      {narrow && (
        <div className="flex items-center justify-between bg-inset px-3 py-2">
          {all}
          <SegmentedChips>
            <ChipGroup aria-label="빠른 편집" items={MODES} value={mode} onValueChange={setMode} />
          </SegmentedChips>
        </div>
      )}
      {(!narrow || selected.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 bg-inset px-3 py-2">
          <strong className="num">{formatNumber(selected.length)}개 선택</strong>
          {narrow && (
            <Button size="sm" onClick={openBulk}>
              일괄 변경
            </Button>
          )}
          {!narrow && (
            <>
              {GROUPS.map(({ label, slots }) => {
                const pickGroup = () => replaceSelection(slots)

                return (
                  <Button key={label} size="sm" onClick={pickGroup}>
                    {label}
                  </Button>
                )
              })}
              <Button size="sm" variant="ghost" disabled={!selected.length} onClick={clear}>
                선택 해제
              </Button>
            </>
          )}
          <BulkControls narrow={narrow} bulkActions={bulkActions} />
        </div>
      )}
      {!narrow && (
        <div className={`${ROW} text-xs font-medium text-fg-subtle`}>
          {all}
          <span>부위</span>
          <span>장비명</span>
          <span>강화, 증폭</span>
          <span>조율</span>
          <span>마법부여</span>
        </div>
      )}
      {equipment.map((target, index) => {
        const { slot, key } = target
        const draft = draftOf(slot, changes)
        const changeSelection: NonNullable<CheckboxProps['onCheckedChange']> = (on, details) =>
          selectRange(index, on, 'shiftKey' in details.event && details.event.shiftKey === true)
        const item = <ItemText item={resolved[slot.slotId] ?? slot} potency={draft.potency} />

        return (
          <Fragment key={key}>
            <EquipmentRow
              target={target}
              item={item}
              changes={changes}
              narrow={narrow}
              mode={mode}
              selectedKey={selectedKey}
              checked={selected.includes(slot.slotId)}
              changed={changed.has(slot.slotId)}
              onCheckedChange={changeSelection}
              onSelect={onSelect}
              onChange={onChange}
            />
            {selectedKey === key && editor}
          </Fragment>
        )
      })}
      <div className="grid items-start gap-4 p-3 md:grid-cols-3">
        {extras.map(({ slotItem, key }) => {
          const pickItem = () => onSelect(key)
          const id = slotItemChoiceOf(slotItem, changes)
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
