import { LAB_ITEM_TIERS } from '@dfragon/lib/lab-items'
import type { EnchantRole } from '#entities/character'
import { EnchantComparisonSkeleton } from './EnchantComparison'
import { SLOT_GROUPS } from './enchant-quote'

export function EnchantPickerSkeleton() {
  return (
    <div aria-hidden="true" className="lab-enchants-picker-trigger lab-enchants-picker-skeleton">
      <span className="lab-enchants-picker-scope">
        <span className="skeleton-text w-12" />
      </span>
      <span className="lab-enchants-picker-divider" />
      <span className="lab-enchants-picker-placeholder">
        <span className="skeleton-text w-[96px]" />
      </span>
      <span className="lab-enchants-picker-icon">
        <span className="skeleton size-4" />
      </span>
    </div>
  )
}

export function EnchantPresetsSkeleton() {
  return (
    <div aria-hidden="true" className="lab-enchants-presets lab-enchants-presets-skeleton">
      {LAB_ITEM_TIERS.map((tier) => (
        <span key={tier} className="lab-enchants-preset">
          <span className="lab-enchants-preset-inner">
            <span className="skeleton-text w-8" />
            <span className="skeleton-text skeleton-text-xs w-12" />
          </span>
        </span>
      ))}
    </div>
  )
}

function EnchantSummarySkeleton() {
  return (
    <div className="lab-enchants-summary">
      <div className="lab-enchants-summary-metrics">
        <div className="lab-enchants-total-block">
          <span className="lab-enchants-metric-label">
            <span className="skeleton-text skeleton-text-xs w-16" />
            <span className="skeleton-text skeleton-text-xs w-8" />
          </span>
          <span className="lab-enchants-total-value">
            <span className="skeleton inline-block h-4 w-[112px] align-middle" />
          </span>
        </div>
        <div className="lab-enchants-subtotals">
          <div className="lab-enchants-subtotal">
            <span className="lab-enchants-metric-label">
              <span className="skeleton-text skeleton-text-xs w-12" />
            </span>
            <span className="lab-enchants-subtotal-value">
              <span className="skeleton-text inline-block w-16 align-middle" />
            </span>
          </div>
          <div className="lab-enchants-subtotal">
            <span className="lab-enchants-metric-label">
              <span className="skeleton-text skeleton-text-xs w-[96px]" />
            </span>
            <span className="lab-enchants-subtotal-value">
              <span className="skeleton-text inline-block w-16 align-middle" />
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function EnchantSlotSkeleton() {
  return (
    <div className="lab-enchants-row-wrap">
      <div className="lab-enchants-row">
        <div className="lab-enchants-check-cell">
          <span className="skeleton size-4" />
        </div>
        <span className="lab-enchants-slot">
          <span className="skeleton-text w-[40px]" />
        </span>
        <div className="lab-enchants-tier-cell">
          <span className="skeleton h-6 w-16" />
        </div>
        <div className="lab-enchants-item-cell">
          <span className="skeleton size-6 rounded-icon" />
          <span className="skeleton-text w-2/3 max-w-[144px]" />
        </div>
        <div className="lab-enchants-stats-cell">
          <span className="skeleton-text skeleton-text-xs w-3/4 max-w-[128px]" />
        </div>
        <div className="lab-enchants-fame-cell">
          <span className="skeleton-text skeleton-text-xs ml-auto w-8" />
        </div>
        <div className="lab-enchants-price-cell">
          <span className="skeleton-text w-16" />
        </div>
      </div>
    </div>
  )
}

export function EnchantQuoteSkeleton({ role }: { role: EnchantRole }) {
  return (
    <div aria-busy="true">
      <div aria-hidden="true" className="lab-enchants-quote-skeleton">
        <div className="lab-enchants-overview">
          <EnchantComparisonSkeleton role={role} />
          <EnchantSummarySkeleton />
        </div>
        <div className="lab-enchants-colhead">
          <span />
          <span className="skeleton-text skeleton-text-xs w-8" />
          <span className="skeleton-text skeleton-text-xs w-8" />
          <span className="skeleton-text skeleton-text-xs w-12" />
          <span className="skeleton-text skeleton-text-xs w-12" />
          <span className="skeleton-text skeleton-text-xs ml-auto w-8" />
          <span className="skeleton-text skeleton-text-xs ml-auto w-8" />
        </div>
        {SLOT_GROUPS.map(({ id, categories }) => (
          <section className="lab-enchants-group" key={id}>
            <div className="lab-enchants-group-head">
              <div className="lab-enchants-group-left">
                <span className="skeleton size-4" />
                <span className="skeleton-text w-[72px]" />
                <span className="skeleton-text skeleton-text-xs w-8" />
              </div>
              <span className="skeleton-text w-16" />
            </div>
            {categories.map((category) => (
              <EnchantSlotSkeleton key={category} />
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
