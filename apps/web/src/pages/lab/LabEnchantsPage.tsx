import { LAB_ITEM_TIERS, type LabItemTier } from '@dfragon/lib/lab-items'
import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import { PageNote } from '#shared/ui/PageNote'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { useLabItems } from './api/useLabItems'
import { goldText } from './gold-text'
import { LabItemTable } from './LabItemTable'
import { LabTabs } from '#widgets/lab-tabs'
import {
  accessoryRowsOf,
  type EnchantRole,
  enchantRowsOf,
  goldTotalOf,
  hasLabItems,
  lastCheckedAtOf
} from './lab-tables'

const ROLE_CHOICES = [
  { value: 'dealer', label: '딜러' },
  { value: 'buffer', label: '버퍼' }
] as const

const TIER_CHOICES = LAB_ITEM_TIERS.map((tier) => ({ value: tier, label: tier }))

const ACCESSORY_TITLE = '칭호, 크리쳐, 오라'

type Filters = Readonly<{
  role: EnchantRole
  tier: LabItemTier | null
  onRoleChange: (role: EnchantRole) => void
  onTierChange: (tier: LabItemTier | null) => void
}>

export function LabEnchantsPage(): React.JSX.Element {
  const [role, setRole] = useState<EnchantRole>('dealer')
  const [tier, setTier] = useState<LabItemTier | null>('종결')

  return (
    <div className="flex flex-col">
      <LabTabs />
      <LabEnchantsBody role={role} tier={tier} onRoleChange={setRole} onTierChange={setTier} />
    </div>
  )
}

function FilterChips({
  role,
  tier,
  onRoleChange,
  onTierChange,
  goldTotal = null
}: Filters & { goldTotal?: number | null }): React.JSX.Element {
  return (
    <div className="section flex flex-wrap items-center gap-x-6 gap-y-3 px-4">
      <ChipGroup aria-label="역할" items={ROLE_CHOICES} value={role} onValueChange={onRoleChange} />
      <SegmentedChips
        aria-label="등급"
        items={TIER_CHOICES}
        value={tier}
        onValueChange={onTierChange}
      />
      {goldTotal !== null && (
        <p className="m-0 ml-auto tabular-nums">
          <span className="text-fg-muted">총 구매 가격 </span>
          <b>{goldText(goldTotal)}</b>
        </p>
      )}
    </div>
  )
}

function emptyTitleOf(tier: LabItemTier | null): string {
  if (tier === null) {
    return '마법부여 카드가 없습니다.'
  }

  return `${tier} 마법부여 카드가 없습니다.`
}

function LabEnchantsBody(filters: Filters): React.JSX.Element {
  const { role, tier } = filters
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
      const { groups } = result.value

      if (!hasLabItems(groups)) {
        return <p className="section state">마법부여 카드가 없습니다.</p>
      }

      const enchantRows = enchantRowsOf(groups, role, tier)
      const accessoryRows = accessoryRowsOf(groups, tier)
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
            {filterChips}
            <p className="section state">{emptyTitleOf(tier)}</p>
            {lastCheckedNote}
          </>
        )
      }

      // 같은 부위의 여러 등급을 함께 사지 않으므로 등급을 골랐을 때만 합계를 보인다.
      const goldTotal = tier === null ? null : goldTotalOf(enchantRows) + goldTotalOf(accessoryRows)

      return (
        <>
          <FilterChips {...filters} goldTotal={goldTotal} />
          {enchantRows.length > 0 && (
            <LabItemTable
              categoryLabel="부위"
              itemLabel="카드"
              rows={enchantRows}
              role={role}
              withFame
            />
          )}
          {accessoryRows.length > 0 && (
            <section aria-label={ACCESSORY_TITLE}>
              <h2 className="section-title">{ACCESSORY_TITLE}</h2>
              <LabItemTable categoryLabel="종류" itemLabel="아이템" rows={accessoryRows} withFame />
            </section>
          )}
          {lastCheckedNote}
        </>
      )
    }
  }
}
