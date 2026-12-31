import { cardOptionRows, type EnchantRole } from '@dfragon/lib/enchant-options'
import { LAB_ITEM_TIERS, type LabItemCategory, type LabItemTier } from '@dfragon/lib/lab-items'
import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import {
  Button,
  Checkbox,
  ChipGroup,
  Collapsible,
  MotionChevron,
  SearchIcon,
  Select,
  Tooltip
} from '@dfragon/ui'
import { useMemo, useState } from 'react'
import { enchantLabelsForDisplay, ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import { PageNote } from '#shared/ui/PageNote'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { ItemDetailTooltip } from '#widgets/item-tooltip'
import { CharacterPickerDialog } from './CharacterPickerDialog'
import {
  BOARD_LAST_CHECKED_AT,
  type BoardCharacterProfile,
  type BoardCharacterSlotState,
  type BoardItemGroup,
  type BoardLabItem,
  enchantsBoardCharacters,
  enchantsBoardGroups
} from './enchants-board.fixture'
import './enchants-board.css'

const integer = numberFormatter()

const ROLE_CHOICES = [
  { value: 'dealer', label: '딜러' },
  { value: 'buffer', label: '버퍼' }
] as const

const TIER_RANK: Readonly<Record<LabItemTier, number>> = {
  종결: 3,
  준종결: 2,
  배럭: 1
}

const CATEGORY_NAMES: Readonly<Record<LabItemCategory, string>> = {
  SHOULDER: '머리어깨',
  JACKET: '상의',
  PANTS: '하의',
  WAIST: '벨트',
  SHOES: '신발',
  WEAPON: '무기',
  WRIST: '팔찌',
  AMULET: '목걸이',
  RING: '반지',
  SUPPORT: '보조장비',
  MAGIC_STON: '마법석',
  EARRING: '귀걸이',
  TITLE: '칭호',
  CREATURE: '크리쳐',
  AURA: '오라'
}

type SlotGroupId = 'armor' | 'weaponAccessory' | 'special' | 'accessory'

type SlotGroupConfig = Readonly<{
  id: SlotGroupId
  title: string
  isAccessory: boolean
  categories: readonly LabItemCategory[]
}>

const SLOT_GROUPS: readonly SlotGroupConfig[] = [
  {
    id: 'armor',
    title: '방어구',
    isAccessory: false,
    categories: ['SHOULDER', 'JACKET', 'PANTS', 'WAIST', 'SHOES']
  },
  {
    id: 'weaponAccessory',
    title: '무기, 악세서리',
    isAccessory: false,
    categories: ['WEAPON', 'WRIST', 'AMULET', 'RING']
  },
  {
    id: 'special',
    title: '특수장비',
    isAccessory: false,
    categories: ['SUPPORT', 'MAGIC_STON', 'EARRING']
  },
  {
    id: 'accessory',
    title: '칭호, 크리쳐, 오라',
    isAccessory: true,
    categories: ['TITLE', 'CREATURE', 'AURA']
  }
]

const ALL_CATEGORIES: readonly LabItemCategory[] = SLOT_GROUPS.flatMap((group) => group.categories)

type CharacterSlotStatus = 'owned' | 'upgrade' | 'missing' | null

function characterSlotStatusOf(
  current: BoardCharacterSlotState | undefined,
  targetTier: LabItemTier
): CharacterSlotStatus {
  if (current === undefined) {
    return null
  }

  if (current.tier === null) {
    return 'missing'
  }

  if (TIER_RANK[current.tier] >= TIER_RANK[targetTier]) {
    return 'owned'
  }

  return 'upgrade'
}

function defaultExcludedForCharacter(
  character: BoardCharacterProfile | null,
  presetTier: LabItemTier,
  tierOverrides: Partial<Record<LabItemCategory, LabItemTier>>
): Set<LabItemCategory> {
  const excluded = new Set<LabItemCategory>()

  if (character === null) {
    return excluded
  }

  for (const category of ALL_CATEGORIES) {
    const targetTier = tierOverrides[category] ?? presetTier
    const status = characterSlotStatusOf(character.slots[category], targetTier)

    if (status === 'owned') {
      excluded.add(category)
    }
  }

  return excluded
}

function formatUnifiedGold(value: number): string {
  if (value === 0) {
    return '0'
  }

  if (value < 100_000) {
    return integer.format(value)
  }

  const roundedMan = Math.round(value / 10_000)
  const eok = Math.floor(roundedMan / 10_000)
  const man = roundedMan % 10_000

  if (eok > 0 && man > 0) {
    return `${integer.format(eok)}억 ${integer.format(man)}만`
  }

  if (eok > 0) {
    return `${integer.format(eok)}억`
  }

  return `${integer.format(man)}만`
}

function formatPresetGold(value: number): string {
  if (value >= 100_000_000) {
    const eok = Math.floor(value / 100_000_000)
    const man = Math.round((value % 100_000_000) / 10_000)

    if (man === 0) {
      return `${integer.format(eok)}억`
    }

    return `${integer.format(eok)}억 ${integer.format(man)}만`
  }

  return formatUnifiedGold(value)
}

function formatShortDate(isoDate: string): string {
  const [, month, day] = isoDate.split('-')

  return `${Number(month)}/${Number(day)}`
}

function effectiveGoldOf(item: BoardLabItem | undefined): number | null {
  if (item === undefined) {
    return null
  }

  if (item.unitPrice !== null) {
    return item.unitPrice
  }

  if (item.lastSale !== null) {
    return item.lastSale.unitPrice
  }

  return null
}

function pickRepresentative(items: readonly BoardLabItem[]): BoardLabItem | undefined {
  if (items.length === 0) {
    return undefined
  }

  let cheapestListing: BoardLabItem | undefined
  for (const item of items) {
    if (
      item.unitPrice !== null &&
      (cheapestListing === undefined || item.unitPrice < (cheapestListing.unitPrice ?? Infinity))
    ) {
      cheapestListing = item
    }
  }

  if (cheapestListing !== undefined) {
    return cheapestListing
  }

  let cheapestCurrency: BoardLabItem | undefined
  for (const item of items) {
    if (item.cost === null) {
      continue
    }

    if (
      cheapestCurrency === undefined ||
      (item.cost.currencyName === cheapestCurrency.cost?.currencyName &&
        item.cost.count < cheapestCurrency.cost.count)
    ) {
      cheapestCurrency = item
    }
  }

  if (cheapestCurrency !== undefined) {
    return cheapestCurrency
  }

  let latestSale: BoardLabItem | undefined
  for (const item of items) {
    if (item.lastSale === null) {
      continue
    }

    if (
      latestSale === undefined ||
      item.lastSale.soldDate > (latestSale.lastSale?.soldDate ?? '')
    ) {
      latestSale = item
    }
  }

  if (latestSale !== undefined) {
    return latestSale
  }

  return items[0]
}

function findGroupItems(
  groups: readonly BoardItemGroup[],
  category: LabItemCategory,
  role: EnchantRole,
  tier: LabItemTier
): readonly BoardLabItem[] {
  const match = groups.find(
    (group) =>
      group.category === category &&
      group.tier === tier &&
      (group.role === role || group.role === 'all')
  )

  if (match !== undefined) {
    return match.items
  }

  return []
}

function presetTotalOf(
  groups: readonly BoardItemGroup[],
  role: EnchantRole,
  tier: LabItemTier,
  character: BoardCharacterProfile | null
): number {
  let sum = 0

  for (const category of ALL_CATEGORIES) {
    if (character !== null) {
      const status = characterSlotStatusOf(character.slots[category], tier)
      if (status === 'owned') {
        continue
      }
    }

    const rep = pickRepresentative(findGroupItems(groups, category, role, tier))
    const gold = effectiveGoldOf(rep)

    if (gold !== null) {
      sum += gold
    }
  }

  return sum
}

function summarizeCardStats(
  item: BoardLabItem,
  role: EnchantRole
): { primary: string | null; secondary: string | null } {
  if (!item.card) {
    return { primary: null, secondary: null }
  }

  const rows = cardOptionRows(item.card, role)
  const display = enchantLabelsForDisplay(
    rows.map(({ name, value }) => ({ name, value })),
    null,
    role
  )

  if (display.length === 0) {
    return { primary: null, secondary: null }
  }

  const emphasized = display.filter((option) => option.emphasized)
  const rest = display.filter((option) => !option.emphasized)

  if (emphasized.length > 0) {
    const primary = emphasized
      .slice(0, 2)
      .map((option) => option.label)
      .join(', ')
    const secondary = emphasized.length === 1 && rest.length > 0 ? rest[0].label : null

    return { primary, secondary }
  }

  const primary = display[0].label
  const secondary = display.length > 1 ? display[1].label : null

  return { primary, secondary }
}

type CandidateSection = Readonly<{
  key: string
  label: string
  items: readonly BoardLabItem[]
}>

function groupCandidates(items: readonly BoardLabItem[]): CandidateSection[] {
  const byKey = new Map<string, { label: string; items: BoardLabItem[] }>()
  let nullCounter = 0

  for (const item of items) {
    const key = item.performanceKey ?? `__unique_${nullCounter++}`
    const existing = byKey.get(key)

    if (existing !== undefined) {
      existing.items.push(item)
    } else {
      byKey.set(key, { label: item.performanceLabel ?? '동일 성능', items: [item] })
    }
  }

  const entries = Array.from(byKey.entries())
  if (entries.length === 1) {
    return [
      {
        key: entries[0][0],
        label: `동일 성능 ${entries[0][1].items.length}개`,
        items: entries[0][1].items
      }
    ]
  }

  return entries.map(([key, section]) => {
    const countSuffix = section.items.length > 1 ? ` ${section.items.length}개` : ''

    return {
      key,
      label: `${section.label}${countSuffix}`,
      items: section.items
    }
  })
}

function cheapestGoldAmong(candidates: readonly BoardLabItem[]): number | null {
  let min: number | null = null

  for (const candidate of candidates) {
    const candidateGold = effectiveGoldOf(candidate)
    if (candidateGold !== null && (min === null || candidateGold < min)) {
      min = candidateGold
    }
  }

  return min
}

function itemTooltipDetailOf(item: BoardLabItem) {
  const card = item.card ?? null

  return {
    name: item.itemName,
    rarity: item.itemRarity,
    itemType: null,
    typeDetail: null,
    availableLevel: null,
    fame: item.fame,
    card,
    status: [],
    explain: null,
    flavorText: null
  }
}

type ResolvedSlot = Readonly<{
  tier: LabItemTier
  overridden: boolean
  candidates: readonly BoardLabItem[]
  selected: BoardLabItem | undefined
  defaultItem: BoardLabItem | undefined
  included: boolean
  characterSlot: BoardCharacterSlotState | undefined
  characterStatus: CharacterSlotStatus
}>

function CharacterPickerTrigger({
  placeholder,
  onClick
}: {
  placeholder: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="enchants-board-picker-trigger focus-ring"
    >
      <span className="enchants-board-picker-scope">전체 서버</span>
      <span className="enchants-board-picker-divider" aria-hidden="true" />
      <span className="enchants-board-picker-placeholder">{placeholder}</span>
      <span className="enchants-board-picker-icon" aria-hidden="true">
        <SearchIcon className="size-icon-sm" />
      </span>
    </button>
  )
}

function PresetButton({
  tier,
  active,
  total,
  onSelect
}: {
  tier: LabItemTier
  active: boolean
  total: number
  onSelect: (tier: LabItemTier) => void
}): React.JSX.Element {
  function handleClick(): void {
    onSelect(tier)
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={handleClick}
      className="enchants-board-preset focus-ring"
    >
      <span className="enchants-board-preset-inner">
        <span>{tier}</span>
        <span className="enchants-board-preset-price">{formatPresetGold(total)}</span>
      </span>
    </button>
  )
}

function SlotTierSelect({
  slotName,
  tier,
  overridden,
  onChange
}: {
  slotName: string
  tier: LabItemTier
  overridden: boolean
  onChange: (nextTier: LabItemTier | null) => void
}): React.JSX.Element {
  function handleValueChange(value: string | null): void {
    onChange(value as LabItemTier | null)
  }

  return (
    <div className="enchants-board-tier-cell">
      <div className={overridden ? 'enchants-board-tier-overridden' : undefined}>
        <Select.Root value={tier} onValueChange={handleValueChange}>
          <Select.Trigger size="2xs" aria-label={`${slotName} 등급`}>
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label={`${slotName} 등급 선택`}>
            {LAB_ITEM_TIERS.map((optionTier) => (
              <Select.Item key={optionTier} value={optionTier}>
                <Select.ItemText>{optionTier}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      </div>
    </div>
  )
}

function SlotPriceCell({
  item,
  included,
  characterStatus
}: {
  item: BoardLabItem
  included: boolean
  characterStatus: CharacterSlotStatus
}): React.JSX.Element {
  const showOwnedBadge = characterStatus === 'owned' && !included

  if (item.cost !== null) {
    return (
      <div className="enchants-board-price-cell">
        <span className="enchants-board-cost-badge">
          {item.cost.currencyName} {integer.format(item.cost.count)}
        </span>
        {showOwnedBadge && <span className="enchants-board-owned-badge">보유 중</span>}
      </div>
    )
  }

  const gold = effectiveGoldOf(item)
  if (gold === null) {
    return (
      <div className="enchants-board-price-cell">
        <span className="text-fg-subtle">{MISSING_VALUE}</span>
        {showOwnedBadge && <span className="enchants-board-owned-badge">보유 중</span>}
      </div>
    )
  }

  const isMajorPrice = gold >= 10_000_000
  const isLastSale = item.unitPrice === null && item.lastSale !== null
  const priceClass = isMajorPrice ? 'enchants-board-price-major' : 'enchants-board-price-minor'
  const excludedClass = !included ? 'enchants-board-price-excluded' : ''

  return (
    <div className="enchants-board-price-cell">
      <Tooltip.Root>
        <Tooltip.Trigger
          delay={0}
          closeDelay={0}
          render={
            <span className={`${priceClass} ${excludedClass}`}>{formatUnifiedGold(gold)}</span>
          }
        />
        <Tooltip.Popup side="left" align="center" sideOffset={6}>
          <span className="tooltip-card block px-2 py-1 tabular-nums">{goldText(gold)}</span>
        </Tooltip.Popup>
      </Tooltip.Root>
      {showOwnedBadge && <span className="enchants-board-owned-badge">보유 중</span>}
      {!showOwnedBadge && isLastSale && item.lastSale && (
        <span className="enchants-board-sale-badge">
          최근 거래 {formatShortDate(item.lastSale.soldDate)}
        </span>
      )}
    </div>
  )
}

function CandidatePriceValue({ candidate }: { candidate: BoardLabItem }): React.JSX.Element {
  if (candidate.cost !== null) {
    return (
      <span className="enchants-board-cost-badge">
        {candidate.cost.currencyName} {integer.format(candidate.cost.count)}
      </span>
    )
  }

  const gold = effectiveGoldOf(candidate)
  if (gold !== null) {
    return <span className="font-semibold text-fg">{formatUnifiedGold(gold)}</span>
  }

  return <span className="text-fg-subtle">{MISSING_VALUE}</span>
}

function CandidateRow({
  candidate,
  isSelected,
  cheapestGold,
  onSelect
}: {
  candidate: BoardLabItem
  isSelected: boolean
  cheapestGold: number | null
  onSelect: (itemName: string) => void
}): React.JSX.Element {
  const rarity = itemRarityOfGrade(candidate.itemRarity)
  const gold = effectiveGoldOf(candidate)
  const isLastSale = candidate.unitPrice === null && candidate.lastSale !== null
  const diff = gold !== null && cheapestGold !== null ? gold - cheapestGold : null

  function handleSelect(): void {
    onSelect(candidate.itemName)
  }

  return (
    <li className="enchants-board-candidate" data-selected={isSelected}>
      <button
        type="button"
        onClick={handleSelect}
        className="enchants-board-candidate-select focus-ring"
      >
        <span className="enchants-board-candidate-radio" aria-hidden="true">
          {isSelected && <span className="enchants-board-candidate-radio-dot" />}
        </span>
        <ItemIcon itemId={candidate.itemId} rarity={rarity} size="sm" />
        <span className="min-w-0 truncate font-semibold">{candidate.itemName}</span>
      </button>

      <div className="enchants-board-candidate-price">
        {isLastSale && candidate.lastSale && (
          <span className="enchants-board-sale-badge">
            최근 거래 {formatShortDate(candidate.lastSale.soldDate)}
          </span>
        )}
        {diff === 0 && gold !== null && <span className="enchants-board-cheapest-tag">최저가</span>}
        {diff !== null && diff > 0 && (
          <span className="enchants-board-diff-tag">+{formatUnifiedGold(diff)}</span>
        )}
        <CandidatePriceValue candidate={candidate} />
      </div>

      <span className="enchants-board-copy-wrap">
        <ClipboardCopyButton text={candidate.itemName} />
      </span>
    </li>
  )
}

function CharacterCurrentStatus({
  characterSlot,
  characterStatus
}: {
  characterSlot: BoardCharacterSlotState | undefined
  characterStatus: CharacterSlotStatus
}): React.ReactNode {
  if (characterStatus === null) {
    return null
  }

  if (characterStatus === 'missing') {
    return <span className="enchants-board-missing-badge">미부여</span>
  }

  if (characterStatus === 'upgrade' && characterSlot?.currentLabel) {
    return (
      <span className="enchants-board-current-note">
        현재 {characterSlot.tier} ({characterSlot.currentLabel})
      </span>
    )
  }

  if (characterStatus === 'owned' && characterSlot?.currentLabel) {
    return <span className="enchants-board-current-note">현재 {characterSlot.currentLabel}</span>
  }

  return null
}

function SlotRow({
  category,
  slot,
  role,
  isAccessory,
  isOpen,
  onToggleIncluded,
  onToggleExpanded,
  onTierChange,
  onSelectCandidate
}: {
  category: LabItemCategory
  slot: ResolvedSlot
  role: EnchantRole
  isAccessory: boolean
  isOpen: boolean
  onToggleIncluded: (category: LabItemCategory, checked: boolean) => void
  onToggleExpanded: (category: LabItemCategory) => void
  onTierChange: (category: LabItemCategory, nextTier: LabItemTier | null) => void
  onSelectCandidate: (category: LabItemCategory, itemName: string) => void
}): React.JSX.Element {
  const { tier, overridden, candidates, selected, included, characterSlot, characterStatus } = slot
  const slotName = CATEGORY_NAMES[category]

  function handleTierChange(nextTier: LabItemTier | null): void {
    onTierChange(category, nextTier)
  }

  function handleIncludedChange(checked: boolean): void {
    onToggleIncluded(category, checked)
  }

  function handleOpenChange(): void {
    onToggleExpanded(category)
  }

  function handleCandidateSelect(itemName: string): void {
    onSelectCandidate(category, itemName)
  }

  if (selected === undefined) {
    return (
      <div className="enchants-board-row-wrap">
        <div className="enchants-board-row" data-excluded="true">
          <div className="enchants-board-check-cell">
            <Checkbox aria-label={`${slotName} 선택`} checked={false} disabled />
          </div>
          <span className="enchants-board-slot">{slotName}</span>
          <SlotTierSelect
            slotName={slotName}
            tier={tier}
            overridden={overridden}
            onChange={handleTierChange}
          />
          <div className="enchants-board-item-cell text-fg-subtle">해당 등급 없음</div>
          <div className="enchants-board-stats-cell text-fg-subtle">{MISSING_VALUE}</div>
          <div className="enchants-board-fame-cell text-fg-subtle">{MISSING_VALUE}</div>
          <div className="enchants-board-price-cell text-fg-subtle">{MISSING_VALUE}</div>
        </div>
      </div>
    )
  }

  const rarity = itemRarityOfGrade(selected.itemRarity)
  const stats = summarizeCardStats(selected, role)
  const candidateSections = isOpen ? groupCandidates(candidates) : []
  const cheapestGold = cheapestGoldAmong(candidates)

  return (
    <Collapsible.Root
      open={isOpen}
      onOpenChange={handleOpenChange}
      className="enchants-board-row-wrap"
    >
      <div className="enchants-board-row" data-excluded={!included} data-expanded={isOpen}>
        <div className="enchants-board-check-cell">
          <Checkbox
            aria-label={`${slotName} 견적 포함`}
            checked={included}
            onCheckedChange={handleIncludedChange}
          />
        </div>

        <span className="enchants-board-slot">{slotName}</span>

        <SlotTierSelect
          slotName={slotName}
          tier={tier}
          overridden={overridden}
          onChange={handleTierChange}
        />

        <div className="enchants-board-item-cell">
          <ItemDetailTooltip
            item={itemTooltipDetailOf(selected)}
            role={isAccessory ? undefined : role}
          >
            <div className="enchants-board-item-main">
              <ItemIcon itemId={selected.itemId} rarity={rarity} size="sm" />
              <span className="enchants-board-item-name">{selected.itemName}</span>
            </div>
          </ItemDetailTooltip>
          <span className="enchants-board-copy-wrap">
            <ClipboardCopyButton text={selected.itemName} />
          </span>
          {candidates.length > 1 && (
            <Collapsible.Trigger
              aria-label={`${slotName} 후보 ${candidates.length}개`}
              className="enchants-board-candidate-trigger focus-ring"
            >
              <span>후보 {candidates.length}</span>
              <MotionChevron variant="flip" open={isOpen} className="size-icon-sm" />
            </Collapsible.Trigger>
          )}
        </div>

        <div className="enchants-board-stats-cell">
          <div className="enchants-board-stats-line">
            {stats.primary !== null && (
              <span className="enchants-board-stat-primary">{stats.primary}</span>
            )}
            {stats.secondary !== null && (
              <span className="enchants-board-stat-secondary">{stats.secondary}</span>
            )}
            {stats.primary === null && characterStatus === null && (
              <span className="text-fg-subtle max-sm:hidden">{MISSING_VALUE}</span>
            )}
            {selected.fame !== null && (
              <span className="enchants-board-fame-mobile">명성 {formatNumber(selected.fame)}</span>
            )}
            {stats.primary === null && selected.fame === null && (
              <span className="text-fg-subtle sm:hidden">{MISSING_VALUE}</span>
            )}
          </div>
          <CharacterCurrentStatus characterSlot={characterSlot} characterStatus={characterStatus} />
        </div>

        <div className="enchants-board-fame-cell">
          {selected.fame !== null ? (
            formatNumber(selected.fame)
          ) : (
            <span className="text-fg-subtle">{MISSING_VALUE}</span>
          )}
        </div>

        <SlotPriceCell item={selected} included={included} characterStatus={characterStatus} />
      </div>

      {candidates.length > 1 && (
        <Collapsible.Panel>
          <div className="enchants-board-candidates">
            {candidateSections.map((section) => (
              <div key={section.key} className="enchants-board-candidate-group">
                <p className="enchants-board-candidate-group-label">{section.label}</p>
                <ul className="enchants-board-candidate-list">
                  {section.items.map((candidate) => (
                    <CandidateRow
                      key={candidate.itemName}
                      candidate={candidate}
                      isSelected={candidate.itemName === selected.itemName}
                      cheapestGold={cheapestGold}
                      onSelect={handleCandidateSelect}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Collapsible.Panel>
      )}
    </Collapsible.Root>
  )
}

function SlotGroupSection({
  group,
  resolvedSlots,
  expanded,
  role,
  onToggleGroup,
  onToggleIncluded,
  onToggleExpanded,
  onTierChange,
  onSelectCandidate
}: {
  group: SlotGroupConfig
  resolvedSlots: ReadonlyMap<LabItemCategory, ResolvedSlot>
  expanded: ReadonlySet<LabItemCategory>
  role: EnchantRole
  onToggleGroup: (categories: readonly LabItemCategory[], checked: boolean) => void
  onToggleIncluded: (category: LabItemCategory, checked: boolean) => void
  onToggleExpanded: (category: LabItemCategory) => void
  onTierChange: (category: LabItemCategory, nextTier: LabItemTier | null) => void
  onSelectCandidate: (category: LabItemCategory, itemName: string) => void
}): React.JSX.Element {
  const availableCategories = group.categories.filter(
    (category) => resolvedSlots.get(category)?.selected !== undefined
  )
  const includedCount = availableCategories.filter(
    (category) => resolvedSlots.get(category)?.included
  ).length
  const allChecked = availableCategories.length > 0 && includedCount === availableCategories.length
  const indeterminate = includedCount > 0 && includedCount < availableCategories.length
  const groupGold = group.categories.reduce((sum, category) => {
    const slot = resolvedSlots.get(category)
    if (!slot?.included || !slot.selected) {
      return sum
    }

    return sum + (effectiveGoldOf(slot.selected) ?? 0)
  }, 0)

  function handleGroupCheck(checked: boolean): void {
    onToggleGroup(group.categories, checked)
  }

  return (
    <section aria-label={group.title} className="enchants-board-group">
      <div className="enchants-board-group-head">
        <div className="enchants-board-group-left">
          <Checkbox
            aria-label={`${group.title} 전체 선택`}
            checked={allChecked}
            indeterminate={indeterminate}
            onCheckedChange={handleGroupCheck}
          />
          <h2 className="enchants-board-group-title">{group.title}</h2>
          <span className="enchants-board-group-count">
            {includedCount} / {availableCategories.length}
          </span>
        </div>
        <span className="enchants-board-group-subtotal">
          {groupGold > 0 ? formatUnifiedGold(groupGold) : MISSING_VALUE}
        </span>
      </div>

      {group.categories.map((category) => {
        const slot = resolvedSlots.get(category)
        if (slot === undefined) {
          return null
        }

        const isOpen = expanded.has(category) && slot.candidates.length > 1

        return (
          <SlotRow
            key={category}
            category={category}
            slot={slot}
            role={role}
            isAccessory={group.isAccessory}
            isOpen={isOpen}
            onToggleIncluded={onToggleIncluded}
            onToggleExpanded={onToggleExpanded}
            onTierChange={onTierChange}
            onSelectCandidate={onSelectCandidate}
          />
        )
      })}
    </section>
  )
}

export type EnchantsBoardProps = Readonly<{
  initialRole?: EnchantRole
  initialTier?: LabItemTier
  initialCharacterId?: string | null
  initialPickerOpen?: boolean
  initialExpanded?: readonly LabItemCategory[]
  initialExcluded?: readonly LabItemCategory[]
  initialTierOverrides?: Partial<Record<LabItemCategory, LabItemTier>>
}>

export function EnchantsBoard({
  initialRole = 'dealer',
  initialTier = '종결',
  initialCharacterId = null,
  initialPickerOpen = false,
  initialExpanded = [],
  initialExcluded,
  initialTierOverrides = {}
}: EnchantsBoardProps): React.JSX.Element {
  const initialCharacter =
    initialCharacterId !== null
      ? (enchantsBoardCharacters.find((character) => character.id === initialCharacterId) ?? null)
      : null

  const [character, setCharacter] = useState<BoardCharacterProfile | null>(initialCharacter)
  const [pickerOpen, setPickerOpen] = useState(initialPickerOpen)
  const [role, setRole] = useState<EnchantRole>(initialCharacter?.role ?? initialRole)
  const [presetTier, setPresetTier] = useState<LabItemTier>(initialTier)
  const [tierOverrides, setTierOverrides] =
    useState<Partial<Record<LabItemCategory, LabItemTier>>>(initialTierOverrides)
  const [selectedNames, setSelectedNames] = useState<Partial<Record<LabItemCategory, string>>>({})
  const [excluded, setExcluded] = useState<ReadonlySet<LabItemCategory>>(() => {
    if (initialExcluded !== undefined) {
      return new Set(initialExcluded)
    }

    return defaultExcludedForCharacter(initialCharacter, initialTier, initialTierOverrides)
  })
  const [expanded, setExpanded] = useState<ReadonlySet<LabItemCategory>>(
    () => new Set(initialExpanded)
  )

  const presetTotals = useMemo(
    () => ({
      종결: presetTotalOf(enchantsBoardGroups, role, '종결', character),
      준종결: presetTotalOf(enchantsBoardGroups, role, '준종결', character),
      배럭: presetTotalOf(enchantsBoardGroups, role, '배럭', character)
    }),
    [character, role]
  )

  const resolvedSlots = useMemo(() => {
    const map = new Map<LabItemCategory, ResolvedSlot>()

    for (const category of ALL_CATEGORIES) {
      const overriddenTier = tierOverrides[category]
      const tier = overriddenTier ?? presetTier
      const candidates = findGroupItems(enchantsBoardGroups, category, role, tier)
      const defaultItem = pickRepresentative(candidates)
      const chosenName = selectedNames[category]
      const selected =
        (chosenName !== undefined
          ? candidates.find((item) => item.itemName === chosenName)
          : undefined) ?? defaultItem
      const characterSlot = character?.slots[category]
      const characterStatus = characterSlotStatusOf(characterSlot, tier)

      map.set(category, {
        tier,
        overridden: overriddenTier !== undefined && overriddenTier !== presetTier,
        candidates,
        selected,
        defaultItem,
        included: !excluded.has(category),
        characterSlot,
        characterStatus
      })
    }

    return map
  }, [character, excluded, presetTier, role, selectedNames, tierOverrides])

  const characterCounts = useMemo(() => {
    if (character === null) {
      return null
    }

    let owned = 0
    let upgrade = 0
    let missing = 0

    for (const category of ALL_CATEGORIES) {
      const slot = resolvedSlots.get(category)
      if (slot === undefined) {
        continue
      }

      if (slot.characterStatus === 'owned') {
        owned += 1
      } else if (slot.characterStatus === 'upgrade') {
        upgrade += 1
      } else if (slot.characterStatus === 'missing') {
        missing += 1
      }
    }

    return { owned, upgrade, missing }
  }, [character, resolvedSlots])

  const summary = useMemo(() => {
    let enchantGold = 0
    let enchantIncluded = 0
    let accessoryGold = 0
    let accessoryIncluded = 0
    const currencies = new Map<string, number>()

    for (const group of SLOT_GROUPS) {
      for (const category of group.categories) {
        const slot = resolvedSlots.get(category)
        if (slot === undefined || slot.selected === undefined) {
          continue
        }

        if (!slot.included) {
          continue
        }

        if (group.isAccessory) {
          accessoryIncluded += 1
        } else {
          enchantIncluded += 1
        }

        const gold = effectiveGoldOf(slot.selected)
        if (gold !== null) {
          if (group.isAccessory) {
            accessoryGold += gold
          } else {
            enchantGold += gold
          }
        }

        if (slot.selected.cost !== null) {
          const prev = currencies.get(slot.selected.cost.currencyName) ?? 0
          currencies.set(slot.selected.cost.currencyName, prev + slot.selected.cost.count)
        }
      }
    }

    const totalGold = enchantGold + accessoryGold
    const baseline = presetTotals[presetTier]

    return {
      totalGold,
      delta: totalGold - baseline,
      enchantGold,
      accessoryGold,
      includedCount: enchantIncluded + accessoryIncluded,
      currencies: Array.from(currencies.entries())
    }
  }, [presetTier, presetTotals, resolvedSlots])

  const baselineExcluded = useMemo(
    () => defaultExcludedForCharacter(character, presetTier, {}),
    [character, presetTier]
  )

  const hasCustomExcluded = useMemo(() => {
    if (excluded.size !== baselineExcluded.size) {
      return true
    }

    for (const category of excluded) {
      if (!baselineExcluded.has(category)) {
        return true
      }
    }

    return false
  }, [baselineExcluded, excluded])

  const isCustomized =
    hasCustomExcluded ||
    Object.keys(tierOverrides).length > 0 ||
    Object.keys(selectedNames).length > 0

  function applyCharacter(nextCharacter: BoardCharacterProfile): void {
    setCharacter(nextCharacter)
    setRole(nextCharacter.role)
    setTierOverrides({})
    setSelectedNames({})
    setExcluded(defaultExcludedForCharacter(nextCharacter, presetTier, {}))
  }

  function openPicker(): void {
    setPickerOpen(true)
  }

  function handleClearCharacter(): void {
    setCharacter(null)
    setTierOverrides({})
    setSelectedNames({})
    setExcluded(new Set())
  }

  function handleRoleChange(nextRole: EnchantRole): void {
    setRole(nextRole)
    setSelectedNames({})
  }

  function handlePresetClick(nextTier: LabItemTier): void {
    setPresetTier(nextTier)
    setTierOverrides({})
    setSelectedNames({})
    setExcluded(defaultExcludedForCharacter(character, nextTier, {}))
  }

  function handleReset(): void {
    setTierOverrides({})
    setSelectedNames({})
    setExcluded(defaultExcludedForCharacter(character, presetTier, {}))
  }

  function toggleCategoryIncluded(category: LabItemCategory, checked: boolean): void {
    setExcluded((prev) => {
      const next = new Set(prev)
      if (checked) {
        next.delete(category)
      } else {
        next.add(category)
      }

      return next
    })
  }

  function toggleGroupIncluded(categories: readonly LabItemCategory[], checked: boolean): void {
    setExcluded((prev) => {
      const next = new Set(prev)
      for (const category of categories) {
        if (checked) {
          next.delete(category)
        } else {
          next.add(category)
        }
      }

      return next
    })
  }

  function toggleExpanded(category: LabItemCategory): void {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(category)) {
        next.delete(category)
      } else {
        next.add(category)
      }

      return next
    })
  }

  function handleSlotTierChange(category: LabItemCategory, nextTier: LabItemTier | null): void {
    if (nextTier === null) {
      return
    }

    setTierOverrides((prev) => {
      const next = { ...prev }
      if (nextTier === presetTier) {
        delete next[category]
      } else {
        next[category] = nextTier
      }

      return next
    })

    setSelectedNames((prev) => {
      const next = { ...prev }
      delete next[category]

      return next
    })

    if (character !== null) {
      const status = characterSlotStatusOf(character.slots[category], nextTier)
      setExcluded((prev) => {
        const next = new Set(prev)
        if (status === 'owned') {
          next.add(category)
        } else {
          next.delete(category)
        }

        return next
      })
    }
  }

  function handleSelectCandidate(category: LabItemCategory, itemName: string): void {
    const slot = resolvedSlots.get(category)
    setSelectedNames((prev) => {
      const next = { ...prev }
      if (slot?.defaultItem?.itemName === itemName) {
        delete next[category]
      } else {
        next[category] = itemName
      }

      return next
    })

    setExpanded((prev) => {
      const next = new Set(prev)
      next.delete(category)

      return next
    })
  }

  const totalLabel = character !== null ? '추가 예상 비용' : '총 예상 비용'

  return (
    <div className="enchants-board">
      {character !== null && (
        <section aria-label="선택한 캐릭터" className="enchants-board-character">
          <div className="enchants-board-character-active">
            <span className="enchants-board-character-name">{character.name}</span>
            <span className="enchants-board-character-meta">
              {character.serverName}, {character.jobName}
            </span>
            <span className="enchants-board-character-fame">
              명성 {formatNumber(character.fame)}
            </span>
            {characterCounts !== null && (
              <div className="enchants-board-status-badges">
                <span className="enchants-board-owned-badge">보유 {characterCounts.owned}</span>
                <span className="enchants-board-upgrade-badge">
                  업그레이드 {characterCounts.upgrade}
                </span>
                {characterCounts.missing > 0 && (
                  <span className="enchants-board-missing-badge">
                    미부여 {characterCounts.missing}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="enchants-board-character-actions">
            <CharacterPickerTrigger placeholder="다른 캐릭터 검색" onClick={openPicker} />
            <Button type="button" variant="secondary" size="sm" onClick={handleClearCharacter}>
              해제
            </Button>
          </div>
        </section>
      )}

      <div className="enchants-board-controls">
        <div className="enchants-board-filters">
          <div className="enchants-board-role-row">
            <SegmentedChips>
              <ChipGroup
                aria-label="역할"
                items={ROLE_CHOICES}
                value={role}
                onValueChange={handleRoleChange}
              />
            </SegmentedChips>
            {isCustomized && (
              <div className="sm:hidden">
                <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
                  초기화
                </Button>
              </div>
            )}
          </div>
          <div role="group" aria-label="등급 프리셋" className="enchants-board-presets">
            {LAB_ITEM_TIERS.map((tier) => (
              <PresetButton
                key={tier}
                tier={tier}
                active={presetTier === tier}
                total={presetTotals[tier]}
                onSelect={handlePresetClick}
              />
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {character === null && (
            <CharacterPickerTrigger placeholder="캐릭터 불러오기" onClick={openPicker} />
          )}
          {isCustomized && (
            <div className="max-sm:hidden">
              <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
                초기화
              </Button>
            </div>
          )}
        </div>
      </div>

      <CharacterPickerDialog
        open={pickerOpen}
        current={character?.roster}
        onOpenChange={setPickerOpen}
        onSelect={applyCharacter}
      />

      <section aria-label="예상 견적" className="enchants-board-summary">
        <div className="enchants-board-summary-metrics">
          <div className="enchants-board-total-block">
            <span className="enchants-board-metric-label">
              <span>{totalLabel}</span>
              <span className="tabular-nums">{summary.includedCount}부위</span>
            </span>
            <div className="enchants-board-total-value-row">
              <Tooltip.Root>
                <Tooltip.Trigger
                  delay={0}
                  closeDelay={0}
                  render={
                    <span tabIndex={0} className="enchants-board-total-value focus-ring">
                      {formatUnifiedGold(summary.totalGold)}
                    </span>
                  }
                />
                <Tooltip.Popup side="bottom" align="start" sideOffset={6}>
                  <span className="tooltip-card block px-2 py-1 tabular-nums">
                    {goldText(summary.totalGold)}
                  </span>
                </Tooltip.Popup>
              </Tooltip.Root>
              {isCustomized && summary.delta !== 0 && (
                <span
                  className={`enchants-board-delta ${
                    summary.delta < 0 ? 'enchants-board-delta-saving' : 'enchants-board-delta-extra'
                  }`}
                >
                  {summary.delta < 0 ? '-' : '+'}
                  {formatUnifiedGold(Math.abs(summary.delta))}
                </span>
              )}
            </div>
          </div>

          <div className="enchants-board-subtotals">
            <div className="enchants-board-subtotal">
              <span className="enchants-board-metric-label">마법부여</span>
              <span className="enchants-board-subtotal-value">
                {formatUnifiedGold(summary.enchantGold)}
              </span>
            </div>
            <div className="enchants-board-subtotal">
              <span className="enchants-board-metric-label">칭호, 크리쳐, 오라</span>
              <span className="enchants-board-subtotal-value">
                {formatUnifiedGold(summary.accessoryGold)}
              </span>
            </div>
          </div>
        </div>

        {summary.currencies.length > 0 && (
          <div className="enchants-board-summary-meta">
            {summary.currencies.map(([name, count]) => (
              <span key={name} className="enchants-board-currency-chip">
                {name} {integer.format(count)}
              </span>
            ))}
          </div>
        )}
      </section>

      <div className="enchants-board-colhead" aria-hidden="true">
        <span />
        <span>부위</span>
        <span>등급</span>
        <span>아이템</span>
        <span>핵심 옵션</span>
        <span className="text-right">명성</span>
        <span className="text-right">가격</span>
      </div>

      {SLOT_GROUPS.map((group) => (
        <SlotGroupSection
          key={group.id}
          group={group}
          resolvedSlots={resolvedSlots}
          expanded={expanded}
          role={role}
          onToggleGroup={toggleGroupIncluded}
          onToggleIncluded={toggleCategoryIncluded}
          onToggleExpanded={toggleExpanded}
          onTierChange={handleSlotTierChange}
          onSelectCandidate={handleSelectCandidate}
        />
      ))}

      <PageNote>
        {'마지막 업데이트 '}
        <RelativeTime at={BOARD_LAST_CHECKED_AT} />
      </PageNote>
    </div>
  )
}
