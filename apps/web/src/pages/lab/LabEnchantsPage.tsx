import { numberFormatter } from '@dfragon/lib/number-format'
import { LAB_ITEM_TIERS, type LabItemTier } from '@dfragon/lib/lab-items'
import { ChipGroup, ToggleChipGroup, Tooltip } from '@dfragon/ui'
import { useState } from 'react'
import { isDevelopmentSite } from '#shared/config/development-site'
import { goldText } from '#shared/lib/gold-text'
import { PageNote } from '#shared/ui/PageNote'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { useLabItems } from './api/useLabItems'
import { developmentEnchantGroups } from './development-enchants'
import { ACCESSORY_TITLE, LabEnchantSlots } from './LabEnchantSlots'
import { LabItemTable } from './LabItemTable'
import {
  accessoryGroupsOf,
  type EnchantRole,
  CATEGORY_NAMES,
  categoryRowsOf,
  enchantGroupsOf,
  type GoldTerm,
  goldTermsOf,
  hasLabItems,
  lastCheckedAtOf
} from './lab-tables'

const ROLE_CHOICES = [
  { value: 'dealer', label: '딜러' },
  { value: 'buffer', label: '버퍼' }
] as const

const TIER_CHOICES = LAB_ITEM_TIERS.map((tier) => ({ value: tier, label: tier }))

const VIEW_CHOICES = [
  { value: 'equipment', label: '장비창' },
  { value: 'list', label: '리스트' }
] as const

type EnchantView = (typeof VIEW_CHOICES)[number]['value']

const integer = numberFormatter()

type Filters = Readonly<{
  role: EnchantRole
  tier: LabItemTier | null
  view: EnchantView
  onRoleChange: (role: EnchantRole) => void
  onTierChange: (tier: LabItemTier | null) => void
  onViewChange: (view: EnchantView) => void
}>

export function LabEnchantsPage(): React.JSX.Element {
  const [role, setRole] = useState<EnchantRole>('dealer')
  const [tier, setTier] = useState<LabItemTier | null>('종결')
  const [view, setView] = useState<EnchantView>('equipment')

  return (
    <div className="flex flex-col">
      <LabEnchantsBody
        role={role}
        tier={tier}
        view={view}
        onRoleChange={setRole}
        onTierChange={setTier}
        onViewChange={setView}
      />
    </div>
  )
}

function FilterChips({
  role,
  tier,
  view,
  onRoleChange,
  onTierChange,
  onViewChange,
  goldTerms = null,
  showsPriceExamples = false
}: Filters & {
  goldTerms?: readonly GoldTerm[] | null
  showsPriceExamples?: boolean
}): React.JSX.Element {
  return (
    <div className="section flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 max-sm:flex-col max-sm:items-stretch max-sm:px-3 max-sm:py-[10px]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:justify-between">
        <SegmentedChips>
          <ChipGroup
            aria-label="역할"
            items={ROLE_CHOICES}
            value={role}
            onValueChange={onRoleChange}
          />
        </SegmentedChips>
        <SegmentedChips>
          <ToggleChipGroup
            aria-label="등급"
            items={TIER_CHOICES}
            value={tier}
            onValueChange={onTierChange}
          />
        </SegmentedChips>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 max-sm:justify-between">
        {goldTerms !== null && <GoldTotal terms={goldTerms} />}
        {showsPriceExamples && (
          <p className="m-0 text-xs text-fg-muted">2026. 12. 22. 기준 가격 예시</p>
        )}
        <div className="ml-auto">
          <SegmentedChips>
            <ChipGroup
              aria-label="보기"
              items={VIEW_CHOICES}
              value={view}
              onValueChange={onViewChange}
            />
          </SegmentedChips>
        </div>
      </div>
    </div>
  )
}

function GoldTotal({ terms }: { terms: readonly GoldTerm[] }): React.JSX.Element {
  const total = terms.reduce((sum, { gold }) => sum + gold, 0)

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <p
            tabIndex={0}
            className="m-0 flex flex-wrap items-baseline gap-x-2 tabular-nums focus-ring"
          />
        }
      >
        <span className="text-fg-muted">총 가격</span>
        <b className="font-mono">{goldText(total)}</b>
      </Tooltip.Trigger>
      <Tooltip.Popup side="bottom" align="end" sideOffset={8}>
        <dl className="tooltip-card m-0 grid grid-cols-[auto_auto_auto] gap-x-2 px-2 py-1 tabular-nums">
          {terms.map(({ category, gold }, index) => (
            <div key={category} className="col-span-3 grid grid-cols-subgrid">
              <dt className="pr-4 text-fg-muted">{CATEGORY_NAMES[category]}</dt>
              <dd className="m-0 text-fg-muted">{index > 0 && '+'}</dd>
              <dd className="m-0 text-right">{integer.format(gold)}</dd>
            </div>
          ))}
          <div className="col-span-3 mt-1 grid grid-cols-subgrid [border-top:var(--tooltip-card-rule)] pt-1 font-bold">
            <dt className="pr-4">총 가격</dt>
            <dd className="m-0" />
            <dd className="m-0 text-right">{integer.format(total)}</dd>
          </div>
        </dl>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function emptyTitleOf(tier: LabItemTier | null): string {
  if (tier === null) {
    return '마법부여 카드가 없습니다.'
  }

  return `${tier} 마법부여 카드가 없습니다.`
}

function LabEnchantsBody(filters: Filters): React.JSX.Element {
  const { role, tier, view } = filters
  const result = useLabItems()
  const filterChips = <FilterChips {...filters} />

  switch (result.status) {
    case 'loading':
      return (
        <>
          {filterChips}
          <div aria-busy="true" className="p-4">
            <span className="skeleton h-[280px]" />
          </div>
        </>
      )
    case 'error':
      return (
        <>
          {filterChips}
          <p role="alert" className="section state state-error">
            마법부여 카드를 받지 못했습니다.
          </p>
        </>
      )
    case 'success': {
      const showsPriceExamples = isDevelopmentSite && result.value.groups.length === 0
      const groups = showsPriceExamples ? developmentEnchantGroups : result.value.groups

      if (!hasLabItems(groups)) {
        return <p className="section state">마법부여 카드가 없습니다.</p>
      }

      const enchantGroups = enchantGroupsOf(groups, role, tier)
      const accessoryGroups = accessoryGroupsOf(groups, tier)
      const enchantRows = categoryRowsOf(enchantGroups)
      const accessoryRows = categoryRowsOf(accessoryGroups)
      const lastCheckedAt = lastCheckedAtOf(groups)
      const lastCheckedNote = lastCheckedAt !== null && (
        <PageNote>
          {'마지막 업데이트 '}
          <RelativeTime at={lastCheckedAt} />
        </PageNote>
      )

      if (enchantRows.length === 0 && accessoryRows.length === 0) {
        return (
          <>
            <FilterChips {...filters} showsPriceExamples={showsPriceExamples} />
            <p className="section state">{emptyTitleOf(tier)}</p>
            {lastCheckedNote}
          </>
        )
      }

      // 같은 부위의 여러 등급을 함께 사지 않으므로 등급을 골랐을 때만 합계를 보인다.
      const goldTerms =
        tier === null || showsPriceExamples
          ? null
          : [...goldTermsOf(enchantRows), ...goldTermsOf(accessoryRows)]
      const tierOnNarrow = tier === null

      return (
        <>
          <FilterChips {...filters} goldTerms={goldTerms} showsPriceExamples={showsPriceExamples} />
          {view === 'equipment' ? (
            <LabEnchantSlots
              groups={[...enchantGroups, ...accessoryGroups]}
              role={role}
              showTier={tierOnNarrow}
            />
          ) : (
            <>
              {enchantRows.length > 0 && (
                <LabItemTable
                  categoryLabel="부위"
                  itemLabel="카드"
                  rows={enchantRows}
                  role={role}
                  withFame
                  tierOnNarrow={tierOnNarrow}
                />
              )}
              {accessoryRows.length > 0 && (
                <section aria-label={ACCESSORY_TITLE}>
                  <h2 className="section-title">{ACCESSORY_TITLE}</h2>
                  <LabItemTable
                    categoryLabel="종류"
                    itemLabel="아이템"
                    rows={accessoryRows}
                    withFame
                    tierOnNarrow={tierOnNarrow}
                  />
                </section>
              )}
            </>
          )}
          {lastCheckedNote}
        </>
      )
    }
  }
}
