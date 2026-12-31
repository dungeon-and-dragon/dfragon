import { LAB_ITEM_TIERS, type LabItemCategory, type LabItemTier } from '@dfragon/lib/lab-items'
import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { BottomSheet, Checkbox, Collapsible, MotionChevron, Select, Tooltip } from '@dfragon/ui'
import { useRef, useState } from 'react'
import { type EnchantRole, ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import type { LabItem } from './api/useLabItems'
import {
  CATEGORY_NAMES,
  effectiveGoldOf,
  formatUnifiedGold,
  summarizeCardStats,
  type CharacterSlotStatus,
  type ResolvedSlot,
  type QuoteSection
} from './enchant-quote'
import type { EquippedSlot } from './equipped-slot'
import { LabItemTooltip } from './LabItemTooltip'

const integer = numberFormatter()
const MAJOR_PRICE_GOLD = 10_000_000

function formatShortDate(isoDate: string): string {
  const [, month, day] = isoDate.split('-')

  return `${Number(month)}/${Number(day)}`
}

function groupCandidates(items: readonly LabItem[], role: EnchantRole) {
  const groups = Map.groupBy(items, (item) => item.performanceKey ?? item)

  return Array.from(groups.values(), (members) => {
    const first = members[0]!
    const stats = summarizeCardStats(first, role)
    const label = groups.size === 1 ? '동일 성능' : (stats.primary ?? first.itemName)
    const count = members.length > 1 ? ` ${formatNumber(members.length)}개` : ''

    return { key: first.itemName, label: label + count, items: members }
  })
}

function cheapestGoldAmong(candidates: readonly LabItem[]): number | null {
  let min: number | null = null

  for (const candidate of candidates) {
    const candidateGold = effectiveGoldOf(candidate)
    if (candidateGold !== null && (min === null || candidateGold < min)) {
      min = candidateGold
    }
  }

  return min
}

function SlotTierSelect({
  mobile,
  slotName,
  tier,
  overridden,
  onChange
}: {
  mobile: boolean
  slotName: string
  tier: LabItemTier
  overridden: boolean
  onChange: (nextTier: LabItemTier) => void
}): React.JSX.Element {
  function handleValueChange(value: string | null): void {
    const next = LAB_ITEM_TIERS.find((option) => option === value)
    if (next) {
      onChange(next)
    }
  }

  return (
    <div className="lab-enchants-tier-cell">
      <div className={overridden ? 'lab-enchants-tier-overridden' : undefined}>
        <Select.Root value={tier} onValueChange={handleValueChange}>
          <Select.Trigger size="2xs" aria-label={`${slotName} 등급`}>
            <Select.Value />
          </Select.Trigger>
          <Select.Popup sheet={mobile} aria-label={`${slotName} 등급 선택`}>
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
  item: LabItem
  included: boolean
  characterStatus: CharacterSlotStatus
}): React.JSX.Element {
  const showOwnedBadge = characterStatus === 'owned' && !included

  if (item.cost !== null) {
    return (
      <div className="lab-enchants-price-cell">
        <span className="lab-enchants-cost-badge">
          {item.cost.currencyName} {integer.format(item.cost.count)}
        </span>
        {showOwnedBadge && <span className="lab-enchants-owned-badge">보유 중</span>}
      </div>
    )
  }

  const gold = effectiveGoldOf(item)
  if (gold === null) {
    return (
      <div className="lab-enchants-price-cell">
        <span className="text-fg-subtle">{MISSING_VALUE}</span>
        {showOwnedBadge && <span className="lab-enchants-owned-badge">보유 중</span>}
      </div>
    )
  }

  const isMajorPrice = item.unitPrice === null || gold >= MAJOR_PRICE_GOLD
  const isLastSale = item.unitPrice === null && item.lastSale !== undefined
  const priceClass = isMajorPrice ? 'lab-enchants-price-major' : 'lab-enchants-price-minor'
  const excludedClass = !included ? 'lab-enchants-price-excluded' : ''

  return (
    <div className="lab-enchants-price-cell">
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
      {showOwnedBadge && <span className="lab-enchants-owned-badge">보유 중</span>}
      {!showOwnedBadge && isLastSale && item.lastSale && (
        <span className="lab-enchants-sale-badge">
          최근 거래 {formatShortDate(item.lastSale.soldDate)}
        </span>
      )}
    </div>
  )
}

function CandidatePriceValue({ candidate }: { candidate: LabItem }): React.JSX.Element {
  if (candidate.cost !== null) {
    return (
      <span className="lab-enchants-cost-badge">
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
  candidate: LabItem
  isSelected: boolean
  cheapestGold: number | null
  onSelect: (itemName: string) => void
}): React.JSX.Element {
  const rarity = itemRarityOfGrade(candidate.itemRarity)
  const gold = effectiveGoldOf(candidate)
  const isLastSale =
    candidate.unitPrice === null && candidate.cost === null && candidate.lastSale !== undefined
  const diff = gold !== null && cheapestGold !== null ? gold - cheapestGold : null

  function handleSelect(): void {
    onSelect(candidate.itemName)
  }

  return (
    <li className="lab-enchants-candidate" data-selected={isSelected}>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={handleSelect}
        className="lab-enchants-candidate-select focus-ring"
      >
        <span className="lab-enchants-candidate-radio" aria-hidden="true">
          {isSelected && <span className="lab-enchants-candidate-radio-dot" />}
        </span>
        <ItemIcon itemId={candidate.itemId} src={candidate.iconUrl} rarity={rarity} size="sm" />
        <span className="min-w-0 truncate font-semibold">{candidate.itemName}</span>
      </button>

      <div className="lab-enchants-candidate-price">
        {isLastSale && candidate.lastSale && (
          <span className="lab-enchants-sale-badge">
            최근 거래 {formatShortDate(candidate.lastSale.soldDate)}
          </span>
        )}
        {diff === 0 && gold !== null && <span className="lab-enchants-cheapest-tag">최저가</span>}
        {diff !== null && diff > 0 && (
          <span className="lab-enchants-diff-tag">+{formatUnifiedGold(diff)}</span>
        )}
        <CandidatePriceValue candidate={candidate} />
      </div>

      <span className="lab-enchants-copy-wrap">
        <ClipboardCopyButton text={candidate.itemName} />
      </span>
    </li>
  )
}

function CharacterCurrentStatus({
  characterSlot,
  characterStatus
}: {
  characterSlot: EquippedSlot | undefined
  characterStatus: CharacterSlotStatus
}): React.ReactNode {
  if (characterStatus === null) {
    return null
  }

  if (characterStatus === 'missing') {
    return <span className="lab-enchants-missing-badge">미부여</span>
  }

  if (characterStatus === 'upgrade' && characterSlot?.currentLabel) {
    return (
      <span className="lab-enchants-current-note">
        현재{' '}
        {characterSlot.tier
          ? `${characterSlot.tier} (${characterSlot.currentLabel})`
          : characterSlot.currentLabel}
      </span>
    )
  }

  if (characterStatus === 'owned' && characterSlot?.currentLabel) {
    return <span className="lab-enchants-current-note">현재 {characterSlot.currentLabel}</span>
  }

  return null
}

type SlotActions = {
  onInclude: (slots: readonly ResolvedSlot[], checked: boolean) => void
  onTierChange: (category: LabItemCategory, tier: LabItemTier) => void
  onSelectCandidate: (category: LabItemCategory, itemName: string) => void
}

function CandidateList({
  slot,
  role,
  onSelect
}: {
  slot: ResolvedSlot
  role: EnchantRole
  onSelect: (itemName: string) => void
}): React.JSX.Element {
  const candidateSections = groupCandidates(slot.candidates, role)
  const cheapestGold = cheapestGoldAmong(slot.candidates)

  return (
    <>
      {candidateSections.map((section) => (
        <div key={section.key} className="lab-enchants-candidate-group">
          <p className="lab-enchants-candidate-group-label">{section.label}</p>
          <ul className="lab-enchants-candidate-list">
            {section.items.map((candidate) => (
              <CandidateRow
                key={candidate.itemName}
                candidate={candidate}
                isSelected={candidate.itemName === slot.selected?.itemName}
                cheapestGold={cheapestGold}
                onSelect={onSelect}
              />
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}

function SlotRow({
  slot,
  mobile,
  role,
  isAccessory,
  actions
}: {
  slot: ResolvedSlot
  mobile: boolean
  role: EnchantRole
  isAccessory: boolean
  actions: SlotActions
}): React.JSX.Element {
  const {
    category,
    tier,
    overridden,
    candidates,
    selected,
    included,
    characterSlot,
    characterStatus
  } = slot
  const slotName = CATEGORY_NAMES[category]
  const [expanded, setOpen] = useState(false)
  const isOpen = expanded && candidates.length > 1
  const trigger = useRef<HTMLButtonElement>(null)

  function handleTierChange(nextTier: LabItemTier): void {
    actions.onTierChange(category, nextTier)
    setOpen(false)
  }

  function handleIncludedChange(checked: boolean): void {
    actions.onInclude([slot], checked)
  }

  function openCandidateSheet(): void {
    setOpen(true)
  }

  function handleCandidateSelect(itemName: string): void {
    actions.onSelectCandidate(category, itemName)
    setOpen(false)
    if (!mobile) {
      trigger.current?.focus({ preventScroll: true })
    }
  }

  if (selected === undefined) {
    return (
      <div className="lab-enchants-row-wrap">
        <div className="lab-enchants-row" data-excluded="true">
          <div className="lab-enchants-check-cell">
            <Checkbox aria-label={`${slotName} 견적 포함`} checked={false} disabled />
          </div>
          <span className="lab-enchants-slot">{slotName}</span>
          <SlotTierSelect
            mobile={mobile}
            slotName={slotName}
            tier={tier}
            overridden={overridden}
            onChange={handleTierChange}
          />
          <div className="lab-enchants-item-cell text-fg-subtle">해당 등급 없음</div>
          <div className="lab-enchants-stats-cell text-fg-subtle">{MISSING_VALUE}</div>
          <div className="lab-enchants-fame-cell text-fg-subtle">{MISSING_VALUE}</div>
          <div className="lab-enchants-price-cell text-fg-subtle">{MISSING_VALUE}</div>
        </div>
      </div>
    )
  }

  const rarity = itemRarityOfGrade(selected.itemRarity)
  const stats = summarizeCardStats(selected, role)
  const candidateCount = formatNumber(candidates.length)
  const candidateLabel = `${slotName} 후보 ${candidateCount}개`
  const triggerContent = (
    <>
      <span>후보 {candidateCount}</span>
      <MotionChevron variant="flip" open={isOpen} className="size-icon-sm" />
    </>
  )
  const candidateList = <CandidateList slot={slot} role={role} onSelect={handleCandidateSelect} />

  return (
    <Collapsible.Root open={isOpen} onOpenChange={setOpen} className="lab-enchants-row-wrap">
      <div className="lab-enchants-row" data-excluded={!included} data-expanded={!mobile && isOpen}>
        <div className="lab-enchants-check-cell">
          <Checkbox
            aria-label={`${slotName} 견적 포함`}
            checked={included}
            onCheckedChange={handleIncludedChange}
          />
        </div>

        <span className="lab-enchants-slot">{slotName}</span>

        <SlotTierSelect
          mobile={mobile}
          slotName={slotName}
          tier={tier}
          overridden={overridden}
          onChange={handleTierChange}
        />

        <div className="lab-enchants-item-cell">
          <LabItemTooltip item={selected} role={isAccessory ? undefined : role}>
            <button type="button" className="lab-enchants-item-main focus-ring">
              <ItemIcon itemId={selected.itemId} src={selected.iconUrl} rarity={rarity} size="sm" />
              <span className="lab-enchants-item-name">{selected.itemName}</span>
            </button>
          </LabItemTooltip>
          <span className="lab-enchants-copy-wrap">
            <ClipboardCopyButton text={selected.itemName} />
          </span>
          {candidates.length > 1 &&
            (mobile ? (
              <button
                type="button"
                ref={trigger}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={candidateLabel}
                className="lab-enchants-candidate-trigger focus-ring"
                onClick={openCandidateSheet}
              >
                {triggerContent}
              </button>
            ) : (
              <Collapsible.Trigger
                ref={trigger}
                aria-label={candidateLabel}
                className="lab-enchants-candidate-trigger focus-ring"
              >
                {triggerContent}
              </Collapsible.Trigger>
            ))}
        </div>

        <div className="lab-enchants-stats-cell">
          <div className="lab-enchants-stats-line">
            {stats.primary !== null && (
              <span className="lab-enchants-stat-primary">{stats.primary}</span>
            )}
            {stats.secondary !== null && (
              <span className="lab-enchants-stat-secondary">{stats.secondary}</span>
            )}
            {stats.primary === null && characterStatus === null && (
              <span className="text-fg-subtle max-sm:hidden">{MISSING_VALUE}</span>
            )}
            {selected.fame !== null && (
              <span className="lab-enchants-fame-mobile">명성 {formatNumber(selected.fame)}</span>
            )}
            {stats.primary === null && selected.fame === null && (
              <span className="text-fg-subtle sm:hidden">{MISSING_VALUE}</span>
            )}
          </div>
          <CharacterCurrentStatus characterSlot={characterSlot} characterStatus={characterStatus} />
        </div>

        <div className="lab-enchants-fame-cell">
          {selected.fame !== null ? (
            formatNumber(selected.fame)
          ) : (
            <span className="text-fg-subtle">{MISSING_VALUE}</span>
          )}
        </div>

        <SlotPriceCell item={selected} included={included} characterStatus={characterStatus} />
      </div>

      {candidates.length > 1 &&
        (mobile ? (
          <BottomSheet
            open={isOpen}
            title={candidateLabel}
            onOpenChange={setOpen}
            finalFocus={trigger}
          >
            {candidateList}
          </BottomSheet>
        ) : (
          <Collapsible.Panel>
            <div className="lab-enchants-candidates">{candidateList}</div>
          </Collapsible.Panel>
        ))}
    </Collapsible.Root>
  )
}

export function EnchantGroup({
  section,
  mobile,
  role,
  actions
}: {
  section: QuoteSection
  mobile: boolean
  role: EnchantRole
  actions: SlotActions
}): React.JSX.Element {
  const { group, rows, subtotal } = section
  const available = rows.filter((slot) => slot.selected !== undefined)
  const includedCount = available.filter((slot) => slot.included).length
  const allChecked = available.length > 0 && includedCount === available.length
  const indeterminate = includedCount > 0 && !allChecked

  function handleGroupCheck(checked: boolean): void {
    actions.onInclude(available, checked)
  }

  return (
    <section aria-label={group.title} className="lab-enchants-group">
      <div className="lab-enchants-group-head">
        <div className="lab-enchants-group-left">
          <Checkbox
            aria-label={`${group.title} 전체 선택`}
            disabled={available.length === 0}
            checked={allChecked}
            indeterminate={indeterminate}
            onCheckedChange={handleGroupCheck}
          />
          <h2 className="lab-enchants-group-title">{group.title}</h2>
          <span className="lab-enchants-group-count">
            {formatNumber(includedCount)} / {formatNumber(available.length)}
          </span>
        </div>
        <span className="lab-enchants-group-subtotal">
          {subtotal > 0 ? formatUnifiedGold(subtotal) : MISSING_VALUE}
        </span>
      </div>

      {rows.map((slot) => (
        <SlotRow
          key={slot.category}
          mobile={mobile}
          slot={slot}
          role={role}
          isAccessory={group.isAccessory}
          actions={actions}
        />
      ))}
    </section>
  )
}
