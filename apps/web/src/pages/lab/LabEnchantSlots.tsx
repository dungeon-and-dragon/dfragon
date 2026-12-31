import { isEnchantCategory, type LabItemCategory, type LabItemTier } from '@dfragon/lib/lab-items'
import { formatNumber } from '@dfragon/lib/number-format'
import { ItemIcon, itemRarityOfGrade, rarityTextClasses } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { LabItem, LabItemGroup } from './api/useLabItems'
import { LabItemPrice } from './LabItemPrice'
import { LabItemTooltip } from './LabItemTooltip'
import { CATEGORY_NAMES, type EnchantRole } from './lab-tables'
import './lab-enchant-slots.css'

const ARMOR_SLOTS = ['SHOULDER', 'JACKET', 'PANTS', 'WAIST', 'SHOES', null] as const
const OTHER_EQUIPMENT_SLOTS = [
  'WEAPON',
  null,
  'WRIST',
  'AMULET',
  'SUPPORT',
  'RING',
  'EARRING',
  'MAGIC_STON'
] as const
const ACCESSORY_SLOTS = ['TITLE', 'CREATURE', 'AURA'] as const
export const ACCESSORY_TITLE = '칭호, 크리쳐, 오라'

type Candidate = Readonly<{ item: LabItem; tier: LabItemTier }>

function candidatesByCategory(groups: readonly LabItemGroup[]): Map<LabItemCategory, Candidate[]> {
  const categories = new Map<LabItemCategory, Candidate[]>()

  for (const { category, tier, items } of groups) {
    const candidates = categories.get(category) ?? []

    for (const item of items) {
      candidates.push({ item, tier })
    }

    categories.set(category, candidates)
  }

  return categories
}

function representativeOf(candidates: readonly Candidate[]): Candidate {
  let lowestPrice = Infinity
  let cheapestListing: Candidate | undefined

  for (const candidate of candidates) {
    const price = candidate.item.unitPrice
    if (price !== null && price < lowestPrice) {
      lowestPrice = price
      cheapestListing = candidate
    }
  }

  if (cheapestListing !== undefined) {
    return cheapestListing
  }

  // 다른 재화끼리는 개수를 비교할 수 없어 처음 등장한 재화 안에서 고른다.
  let exchange: Candidate | undefined
  for (const candidate of candidates) {
    const cost = candidate.item.cost
    if (cost === null) {
      continue
    }

    const current = exchange?.item.cost
    if (!current || (cost.currencyName === current.currencyName && cost.count < current.count)) {
      exchange = candidate
    }
  }

  if (exchange !== undefined) {
    return exchange
  }

  let latest = candidates[0]
  for (const candidate of candidates) {
    const sale = candidate.item.lastSale
    if (sale && sale.soldDate > (latest.item.lastSale?.soldDate ?? '')) {
      latest = candidate
    }
  }

  return latest
}

function SlotDetails({
  category,
  representative,
  others,
  showTier
}: {
  category: LabItemCategory
  representative: Candidate
  others: readonly Candidate[]
  showTier: boolean
}): React.JSX.Element {
  const { item, tier } = representative
  const name = CATEGORY_NAMES[category]
  const goldLabel = item.unitPrice === null && item.lastSale ? '최근 거래가' : '최저가'
  const priceLabel = item.cost !== null ? '교환 재화' : goldLabel
  const candidatesLabel = isEnchantCategory(category) ? '나머지 후보 카드' : '나머지 후보 아이템'

  return (
    <div className="tooltip-card-section tooltip-card-rule lab-enchant-slot-details">
      <p className="tooltip-card-label m-0">
        {name}, {tier}
      </p>
      <dl className="m-0 grid gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-fg-muted">명성</dt>
          <dd className="m-0 text-game-fame tabular-nums">
            {item.fame !== null ? formatNumber(item.fame) : MISSING_VALUE}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-fg-muted">{priceLabel}</dt>
          <dd className="m-0 text-right font-semibold tabular-nums">
            <LabItemPrice item={item} variant="detail" />
          </dd>
        </div>
      </dl>
      {others.length > 0 && (
        <>
          <p className="tooltip-card-label mt-2 mb-1">
            {candidatesLabel} ({formatNumber(others.length)})
          </p>
          <ul className="m-0 grid list-none grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 p-0">
            {others.map(({ item: other, tier: otherTier }) => {
              const rarity = itemRarityOfGrade(other.itemRarity)
              const details = []
              if (showTier) {
                details.push(otherTier)
              }

              if (other.fame !== null) {
                details.push(`명성 ${formatNumber(other.fame)}`)
              }

              return (
                <li
                  key={`${otherTier}:${other.itemName}`}
                  className="col-span-3 grid grid-cols-subgrid items-start"
                >
                  <ItemIcon itemId={other.itemId} src={other.iconUrl} rarity={rarity} size="sm" />
                  <span className={rarityTextClasses[rarity ?? 'unknown']}>
                    {other.itemName}
                    {details.length > 0 && (
                      <span className="block text-fg-muted">{details.join(', ')}</span>
                    )}
                  </span>
                  <span className="text-right tabular-nums">
                    <LabItemPrice item={other} variant="detail" />
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

function Slot({
  category,
  candidates,
  role,
  showTier
}: {
  category: LabItemCategory
  candidates: readonly Candidate[] | undefined
  role: EnchantRole | undefined
  showTier: boolean
}): React.JSX.Element {
  const name = CATEGORY_NAMES[category]
  if (!candidates?.length) {
    return (
      <div className="lab-enchant-slot lab-enchant-slot-empty">
        <span className="lab-enchant-slot-label">{name}</span>
        <span className="lab-enchant-slot-body">
          <span className="lab-enchant-slot-icon-placeholder" aria-hidden="true" />
          <span className="lab-enchant-slot-info">
            <span className="lab-enchant-slot-name text-fg-muted">{MISSING_VALUE}</span>
            <span className="lab-enchant-slot-price text-fg-muted">{MISSING_VALUE}</span>
          </span>
        </span>
      </div>
    )
  }

  const representative = representativeOf(candidates)
  const { item, tier } = representative
  const others = candidates.filter((candidate) => candidate !== representative)
  const rarity = itemRarityOfGrade(item.itemRarity)
  const count =
    others.length > 0 ? (
      <span
        className="lab-enchant-slot-count"
        aria-label={`후보 ${formatNumber(others.length)}개 더 보기`}
      >
        +{formatNumber(others.length)}
      </span>
    ) : null

  return (
    <LabItemTooltip
      key={item.itemName}
      item={item}
      role={role}
      withDetail
      footer={
        <SlotDetails
          category={category}
          representative={representative}
          others={others}
          showTier={showTier}
        />
      }
    >
      <button type="button" className="lab-enchant-slot focus-ring">
        <span className="lab-enchant-slot-top">
          <span className="lab-enchant-slot-label">{name}</span>
          {showTier && <span className="lab-enchant-slot-tier">{tier}</span>}
        </span>
        <span className="lab-enchant-slot-body">
          <span className="lab-enchant-slot-icon">
            <ItemIcon itemId={item.itemId} src={item.iconUrl} rarity={rarity} />
            {count}
          </span>
          <span className="lab-enchant-slot-info">
            <span className={`lab-enchant-slot-name ${rarityTextClasses[rarity ?? 'unknown']}`}>
              {item.itemName}
            </span>
            <span className="lab-enchant-slot-price">
              <LabItemPrice item={item} variant="compact" />
            </span>
          </span>
        </span>
      </button>
    </LabItemTooltip>
  )
}

export function LabEnchantSlots({
  groups,
  role,
  showTier
}: {
  groups: readonly LabItemGroup[]
  role: EnchantRole
  showTier: boolean
}): React.JSX.Element {
  const categories = candidatesByCategory(groups)

  function renderSlot(category: LabItemCategory | null, index: number): React.JSX.Element {
    if (category === null) {
      return <div key={index} aria-hidden="true" />
    }

    return (
      <Slot
        key={category}
        category={category}
        candidates={categories.get(category)}
        role={isEnchantCategory(category) ? role : undefined}
        showTier={showTier}
      />
    )
  }

  return (
    <>
      <section aria-label="장비 마법부여" className="lab-enchant-equipment">
        <div className="lab-enchant-equipment-side">{ARMOR_SLOTS.map(renderSlot)}</div>
        <div className="lab-enchant-equipment-side">{OTHER_EQUIPMENT_SLOTS.map(renderSlot)}</div>
      </section>
      <section aria-label={ACCESSORY_TITLE} className="lab-enchant-accessories">
        <h2 className="section-title">{ACCESSORY_TITLE}</h2>
        <div className="lab-enchant-accessory-slots">{ACCESSORY_SLOTS.map(renderSlot)}</div>
      </section>
    </>
  )
}
