import { formatShortDate } from '#shared/lib/time-format'
import { WEAPON_RELEASE_MAX } from '@dfragon/lib/equipment-variants'
import { LAB_ITEM_TIERS } from '@dfragon/lib/lab-items'
import { Chip, NumberField, Select, Switch } from '@dfragon/ui'
import { Fragment } from 'react'
import {
  EnchantLines,
  type EnchantOption,
  enhancementTextClasses,
  ItemIcon,
  ItemName,
  type ItemView,
  itemRarityOfGrade
} from '#entities/character'
import { ItemTooltip } from '#widgets/item-tooltip'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { useConversionPrices } from '#pages/character-simulator/api/useConversionPrices'
import type { LabEnchantCard } from '#entities/item'
import {
  blackFangConversionOf,
  EMPTY_SLOT_NAME,
  FULL_POTENCY,
  type SimulatorSlot,
  type SimulatorSlotItem,
  type SlotDraft,
  type SlotItemChoice
} from '#pages/character-simulator/model/simulator-draft'
import { ItemPrice, ItemPriceRow } from './ItemPriceRow'
import { TuneSelect } from './TuneSelect'

// 마법부여 선택지 id는 `lab:부위:역할:hash`, 칭호, 크리쳐, 오라 선택지 id는 `lab:종류:hash`, 장비 선택지 id는 32자리 itemId 모양이라 이 값과 겹치지 않는다.
const CURRENT = 'current'
const SIGNED: Intl.NumberFormatOptions = { signDisplay: 'always' }
const CONTROL_LINE = 'flex h-control-sm items-center'

type ItemFace = Readonly<{
  itemId: string | null
  name: string | null
  rarity: ItemView['rarity']
}>

// 하나는 늘 켜져 있는 목록이라 켜진 버튼을 다시 눌러 꺼지는 변화는 버린다.
function ChoiceChip({
  value,
  chosen,
  onChoose,
  ariaLabel,
  children
}: {
  value: string
  chosen: string
  onChoose: (value: string) => void
  ariaLabel?: string
  children: React.ReactNode
}): React.JSX.Element {
  function changePressed(pressed: boolean): void {
    if (pressed) {
      onChoose(value)
    }
  }

  return (
    <Chip pressed={value === chosen} onPressedChange={changePressed} aria-label={ariaLabel}>
      {children}
    </Chip>
  )
}

// 버튼의 아이콘에만 아이템 정보 tooltip을 걸고, 이름은 버튼 글자로 둔다.
function ItemChoiceChip({
  value,
  item,
  chosen,
  onChoose,
  priceRow
}: {
  value: string
  item: ItemFace
  chosen: string
  onChoose: (value: string) => void
  priceRow?: React.ReactNode
}): React.JSX.Element {
  const icon = <ItemIcon itemId={item.itemId} rarity={item.rarity} />
  const described =
    item.itemId !== null ? (
      <ItemTooltip itemId={item.itemId}>
        <span className="flex shrink-0">{icon}</span>
      </ItemTooltip>
    ) : (
      icon
    )
  const itemName = item.name ?? undefined
  const ariaLabel = priceRow !== undefined ? itemName : undefined

  return (
    <ChoiceChip value={value} chosen={chosen} onChoose={onChoose} ariaLabel={ariaLabel}>
      {described}
      {priceRow !== undefined ? (
        <span className="flex min-w-0 grow flex-col gap-1 text-xs">
          <ItemName name={item.name} rarity={item.rarity} weight="normal" />
          {priceRow}
        </span>
      ) : (
        <ItemName name={item.name} rarity={item.rarity} weight="normal" />
      )}
    </ChoiceChip>
  )
}

export function ItemControl({
  slot,
  slotLabel,
  draft,
  onChange
}: {
  slot: SimulatorSlot
  slotLabel: string
  draft: SlotDraft
  onChange: (draft: Partial<SlotDraft>) => void
}): React.JSX.Element {
  const label = `${slotLabel} 교체`
  const chosen = draft.variantId ?? CURRENT
  const worn: ItemFace = { itemId: slot.itemId, name: slot.itemName, rarity: slot.rarity }

  if (slot.variants.length === 0) {
    return (
      <div className={`${CONTROL_LINE} min-w-0 gap-3`}>
        <ItemIcon itemId={slot.itemId} rarity={slot.rarity} />
        <ItemName name={slot.itemName} rarity={slot.rarity} weight="normal" />
      </div>
    )
  }

  function changeItem(value: string): void {
    const variantId = value === CURRENT ? null : value
    onChange({ variantId })
  }

  return (
    <div className="chip-list" role="group" aria-label={label}>
      {slot.wornVariantId === null && (
        <ItemChoiceChip value={CURRENT} item={worn} chosen={chosen} onChoose={changeItem} />
      )}
      {slot.variants.map((variant) => {
        const conversion = blackFangConversionOf(slot, variant.id)

        return (
          <ItemChoiceChip
            key={variant.id}
            value={variant.id}
            item={variant}
            chosen={chosen}
            onChoose={changeItem}
            priceRow={conversion !== null ? <ConversionPriceRow name={conversion} /> : undefined}
          />
        )
      })}
    </div>
  )
}

export function ConversionPriceRow({ name }: { name: string }): React.JSX.Element {
  const result = useConversionPrices()
  const conversion =
    result.status === 'success'
      ? result.value.find((candidate) => candidate.itemName === name)
      : undefined
  const unitPrice = conversion?.unitPrice ?? null

  return <ItemPriceRow name={name} price={{ unitPrice, cost: null }} />
}

export function EquipmentTuneControl({
  slotLabel,
  maxTune,
  draft,
  onChange
}: {
  slotLabel: string
  maxTune: number
  draft: SlotDraft
  onChange: (draft: Partial<SlotDraft>) => void
}): React.JSX.Element {
  function changeTune(tune: number): void {
    onChange({ tune })
  }

  return (
    <TuneSelect
      label={`${slotLabel} 조율`}
      tune={draft.tune}
      maxTune={maxTune}
      onChange={changeTune}
    />
  )
}

export function PotencyControl({
  slotLabel,
  draft,
  onChange
}: {
  slotLabel: string
  draft: SlotDraft
  onChange: (draft: Partial<SlotDraft>) => void
}): React.JSX.Element {
  function changePotency(potency: number): void {
    onChange({ potency })
  }

  return (
    <div className="self-start text-game-precision">
      <NumberField
        aria-label={`${slotLabel} 정밀도`}
        value={draft.potency ?? FULL_POTENCY}
        onValueChange={changePotency}
        min={0}
        max={FULL_POTENCY}
      />
    </div>
  )
}

export function ReleaseControl({
  slotLabel,
  inline = false,
  draft,
  onChange
}: {
  slotLabel: string
  inline?: boolean
  draft: SlotDraft
  onChange: (draft: Partial<SlotDraft>) => void
}): React.JSX.Element {
  function changeRelease(release: number): void {
    onChange({ release })
  }

  return (
    <div
      className={inline ? 'flex shrink-0 items-center gap-2 text-xs text-fg-muted' : 'self-start'}
    >
      {inline && <span>개방률</span>}
      <div className={inline ? 'w-[96px]' : undefined}>
        <NumberField
          aria-label={`${slotLabel} ${inline ? '개방률' : '해방'}`}
          value={draft.release ?? WEAPON_RELEASE_MAX}
          onValueChange={changeRelease}
          min={0}
          max={WEAPON_RELEASE_MAX}
        />
      </div>
      {inline && <span className="num">%</span>}
    </div>
  )
}

export function SlotItemControl({
  asSelect = false,
  slotItem,
  chosen,
  onChange
}: {
  asSelect?: boolean
  slotItem: SimulatorSlotItem
  chosen: string | null
  onChange: (slotItem: SimulatorSlotItem, id: string | null) => void
}): React.JSX.Element {
  const label = `${slotItem.slotName} 교체`
  const value = chosen ?? slotItem.wornChoiceId ?? CURRENT
  const worn: ItemFace = {
    itemId: slotItem.itemId,
    name: slotItem.itemName,
    rarity: slotItem.rarity
  }

  function changeItem(next: string): void {
    const id = next === CURRENT ? null : next
    onChange(slotItem, id)
  }

  const selected = slotItem.choices.find((choice) => choice.id === chosen) ?? worn
  const options = (
    <>
      {slotItem.wornChoiceId === null &&
        (asSelect ? (
          <Select.Item value={CURRENT} aria-label={worn.name ?? EMPTY_SLOT_NAME}>
            <ItemIcon itemId={worn.itemId} rarity={worn.rarity} size="sm" />
            <Select.ItemText>{worn.name ?? EMPTY_SLOT_NAME}</Select.ItemText>
          </Select.Item>
        ) : (
          <>
            <span className="chip-list-label">현재</span>
            <ItemChoiceChip value={CURRENT} item={worn} chosen={value} onChoose={changeItem} />
          </>
        ))}
      {slotItem.choicesStatus === 'error' && (
        <p className="m-0 pt-2 text-xs text-fg-subtle">
          {`${slotItem.slotName} 목록을 불러오지 못했습니다.`}
        </p>
      )}
      {LAB_ITEM_TIERS.map((tier) => {
        const choices = slotItem.choices.filter((choice) => choice.tier === tier)

        if (choices.length === 0) {
          return null
        }

        if (asSelect) {
          return (
            <Select.Group key={tier}>
              <Select.GroupLabel>{tier}</Select.GroupLabel>
              {choices.map((choice) => (
                <Select.Item
                  key={choice.id}
                  value={choice.id}
                  aria-label={choice.name}
                  data-multiline=""
                >
                  <Select.ItemText className="flex min-w-0 grow items-center gap-2">
                    <SlotItemContent choice={choice} />
                  </Select.ItemText>
                </Select.Item>
              ))}
            </Select.Group>
          )
        }

        return (
          <Fragment key={tier}>
            <span className="chip-list-label">{tier}</span>
            {choices.map((choice) => (
              <ChoiceChip
                key={choice.id}
                value={choice.id}
                chosen={value}
                onChoose={changeItem}
                ariaLabel={choice.name}
              >
                <SlotItemContent choice={choice} />
              </ChoiceChip>
            ))}
          </Fragment>
        )
      })}
    </>
  )
  function select(next: string | null) {
    if (next !== null) {
      changeItem(next)
    }
  }

  if (asSelect) {
    return (
      <Select.Root value={value} onValueChange={select}>
        <Select.Trigger size="sm" aria-label={`${slotItem.slotName} 장비 선택`}>
          <span className="flex min-w-0 items-center gap-2">
            <ItemIcon itemId={selected.itemId} rarity={selected.rarity} size="sm" />
            <span className="truncate">{selected.name}</span>
          </span>
        </Select.Trigger>
        <Select.Popup aria-label={label}>{options}</Select.Popup>
      </Select.Root>
    )
  }

  return (
    <div className="chip-list" role="group" aria-label={label}>
      {options}
    </div>
  )
}

function SlotItemContent({ choice }: { choice: SlotItemChoice }) {
  const { itemId, name, rarity, cards } = choice
  const single = cards.length === 1 ? cards[0] : undefined
  const sale = single?.unitPrice === null && single.cost === null ? single.lastSale : undefined

  return (
    <>
      <ItemTooltip itemId={itemId}>
        <span className="flex shrink-0">
          <ItemIcon itemId={itemId} rarity={rarity} />
        </span>
      </ItemTooltip>
      <span className="flex min-w-0 grow flex-col gap-1 text-xs">
        <span className="truncate">
          <ItemName name={name} rarity={rarity} weight="normal" />
        </span>
        {single && single.itemName !== name && (
          <span className="truncate text-fg-muted">{single.itemName}</span>
        )}
        {!single &&
          cards.map((card) => (
            <ItemPriceRow key={card.itemName} name={card.itemName} price={card} />
          ))}
      </span>
      {single && (
        <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-fg-muted">
          {sale && <span>최근 거래 {formatShortDate(sale.soldAt.slice(0, 10))}</span>}
          <ItemPrice price={sale ? { unitPrice: sale.unitPrice, cost: null } : single} />
        </span>
      )}
    </>
  )
}

export function ReinforceControl({
  selectKind = false,
  slot,
  slotLabel,
  draft,
  onChange
}: {
  selectKind?: boolean
  slot: Pick<SimulatorSlot, 'reinforceEditable' | 'reinforceLimit'>
  slotLabel: string
  draft: Pick<SlotDraft, 'amplified' | 'reinforce'>
  onChange: (draft: Partial<SlotDraft>) => void
}): React.JSX.Element {
  const disabled = !slot.reinforceEditable
  const enhancement = draft.amplified ? 'amplify' : 'enhance'
  const tone = disabled ? '' : enhancementTextClasses[enhancement]

  function changeReinforce(reinforce: number): void {
    onChange({ reinforce })
  }

  function changeAmplified(amplified: boolean): void {
    onChange({ amplified })
  }

  const kind = draft.amplified ? '증폭' : '강화'
  function changeKind(value: string | null) {
    if (value !== null) {
      changeAmplified(value === '증폭')
    }
  }

  return (
    <div className={`${CONTROL_LINE} gap-2`}>
      {selectKind && (
        <Select.Root value={kind} disabled={disabled} onValueChange={changeKind}>
          <Select.Trigger aria-label={`${slotLabel} 강화 방식`} size="xs">
            {kind}
          </Select.Trigger>
          <Select.Popup>
            {['강화', '증폭'].map((option) => (
              <Select.Item key={option} value={option}>
                <Select.ItemText>{option}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      )}
      {/* 숫자 칸은 놓인 자리의 글자색을 따르므로 강화, 증폭 색은 감싼 요소가 정한다. */}
      <div className={tone}>
        <NumberField
          aria-label={`${slotLabel} 수치`}
          value={draft.reinforce}
          onValueChange={changeReinforce}
          min={0}
          max={slot.reinforceLimit}
          disabled={disabled}
          format={SIGNED}
        />
      </div>
      {!selectKind && (
        <label className="flex shrink-0 items-center gap-2 text-xs whitespace-nowrap text-fg-muted">
          <Switch
            aria-label={`${slotLabel} 증폭`}
            checked={draft.amplified}
            disabled={disabled}
            onCheckedChange={changeAmplified}
          />
          증폭
        </label>
      )}
    </div>
  )
}

function EnchantCardIcon({ card }: { card: LabEnchantCard | null }): React.JSX.Element {
  if (card === null) {
    return <ItemIcon itemId={null} rarity={null} />
  }

  const rarity = itemRarityOfGrade(card.itemRarity)

  return <ItemIcon itemId={card.itemId} src={card.iconUrl} rarity={rarity} />
}

export function EnchantText({ options }: { options: readonly EnchantOption[] }): React.JSX.Element {
  return (
    <EnchantLines
      options={options}
      variant="simulator"
      empty={<span className="text-fg-subtle">{MISSING_VALUE}</span>}
    />
  )
}

export function EnchantControl({
  slot,
  slotLabel,
  draft,
  onChange
}: {
  slot: SimulatorSlot
  slotLabel: string
  draft: SlotDraft
  onChange: (draft: Partial<SlotDraft>) => void
}): React.JSX.Element {
  const label = `${slotLabel} 마법부여`
  const chosen = draft.enchantId ?? CURRENT

  function changeEnchant(value: string): void {
    const enchantId = value === CURRENT ? null : value
    onChange({ enchantId })
  }

  return (
    <div className="chip-list" role="group" aria-label={label}>
      <span className="chip-list-label">현재</span>
      <ChoiceChip
        value={CURRENT}
        chosen={chosen}
        onChoose={changeEnchant}
        ariaLabel="현재 마법부여"
      >
        <EnchantCardIcon card={slot.wornEnchantCard} />
        <span className="min-w-0 grow text-xs">
          <EnchantText options={slot.enchants} />
        </span>
      </ChoiceChip>
      {slot.enchantChoicesStatus === 'error' && (
        <p className="m-0 pt-2 text-xs text-fg-subtle">마법부여 목록을 불러오지 못했습니다.</p>
      )}
      {LAB_ITEM_TIERS.map((tier) => {
        const choices = slot.enchantChoices.filter((choice) => choice.tier === tier)

        if (choices.length === 0) {
          return null
        }

        return (
          <Fragment key={tier}>
            <span className="chip-list-label">{tier}</span>
            {choices.map((choice) => (
              <ChoiceChip
                key={choice.id}
                value={choice.id}
                chosen={chosen}
                onChoose={changeEnchant}
              >
                <EnchantCardIcon card={choice.cards[0]!} />
                <span className="flex min-w-0 grow flex-col gap-1 text-xs">
                  <span>
                    <EnchantText options={choice.options} />
                  </span>
                  {choice.cards.map((card) => (
                    <ItemPriceRow key={card.itemName} name={card.itemName} price={card} />
                  ))}
                </span>
              </ChoiceChip>
            ))}
          </Fragment>
        )
      })}
    </div>
  )
}

export type TextOption = Readonly<{ id: string; name: string }>

export function TextControl({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: string
  options: readonly TextOption[]
  onChange: (id: string) => void
}): React.JSX.Element {
  function nameOf(id: string): string {
    const option = options.find((candidate) => candidate.id === id)

    if (option === undefined) {
      return MISSING_VALUE
    }

    return option.name
  }

  function changeSet(next: string | null): void {
    if (next != null) {
      onChange(next)
    }
  }

  return (
    <div className="grid min-w-0">
      <Select.Root value={value} onValueChange={changeSet}>
        <Select.Trigger size="sm" aria-label={label}>
          <Select.Value>
            {(id: string) => <span className="min-w-0 truncate">{nameOf(id)}</span>}
          </Select.Value>
        </Select.Trigger>
        <Select.Popup aria-label={label}>
          {options.map((option) => (
            <Select.Item key={option.id} value={option.id}>
              <Select.ItemText>{option.name}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </div>
  )
}

export function TextChoiceControl({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: string
  options: readonly TextOption[]
  onChange: (id: string) => void
}): React.JSX.Element {
  return (
    <div className="chip-list" role="group" aria-label={label}>
      {options.map((option) => (
        <ChoiceChip key={option.id} value={option.id} chosen={value} onChoose={onChange}>
          {option.name}
        </ChoiceChip>
      ))}
    </div>
  )
}
