import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  ChipGroup,
  Collapsible,
  MotionChevron,
  TextField,
  TextFieldLabel,
  TextFieldNumericInput
} from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { effectiveDiscount } from './allocate-charge'
import type { ChargeTierSpec, StandardPlan } from './package-types'
import './standard-charge.css'

function formatWon(amount: number) {
  return `${formatNumber(amount)}원`
}

const CHARGE_MODES = [
  { value: 'discount', label: '매입 할인' },
  { value: 'bonus', label: '추가 적립' }
] as const

function chargeRate(tier: ChargeTierSpec) {
  if ('bonus' in tier) {
    return tier.bonus
  }

  return tier.discount
}

function formatTierSummary(tier: ChargeTierSpec) {
  const rate = formatNumber(chargeRate(tier), { maximumFractionDigits: 2 })
  if ('bonus' in tier) {
    const limit = tier.limit !== null ? `결제 한도 ${formatWon(tier.limit)}` : '제한 없음'

    return `${tier.label} 추가 적립 ${rate}%, ${limit}`
  }

  const limit = tier.limit !== null ? formatWon(tier.limit) : '제한 없음'

  return `${tier.label} ${rate}%, ${limit}`
}

function ChargeField({
  row,
  field,
  onUpdate
}: {
  row: ChargeTierSpec
  field: 'rate' | 'limit'
  onUpdate: (patch: TierPatch) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const percent = field === 'rate'
  const value = percent ? chargeRate(row) : row.limit
  const rateLabel = 'bonus' in row ? '추가 적립률 (%)' : '매입 할인율 (%)'
  const limitLabel = 'bonus' in row ? '결제 한도 (원)' : '할인 한도 (원)'
  const invalid = draft !== null && draft !== '' && Number(draft) !== value

  function handleChange(raw: string, valid: boolean) {
    setDraft(raw)
    if (raw === '') {
      onUpdate(percent ? { rate: 0 } : { limit: null })

      return
    }

    if (valid && Number.isFinite(Number(raw))) {
      onUpdate({ [field]: Number(raw) })
    }
  }

  function handleBlur() {
    setDraft(null)
  }

  return (
    <div className="pkg27-std-field">
      <TextField size="sm" invalid={invalid}>
        <TextFieldLabel>
          <span className="sr-only">{row.label} </span>
          {percent ? rateLabel : limitLabel}
        </TextFieldLabel>
        <TextFieldNumericInput
          decimal={percent}
          min={0}
          max={percent ? 100 : Number.MAX_SAFE_INTEGER}
          step={percent ? 0.01 : 1}
          placeholder={percent ? '0' : '제한 없음'}
          value={draft ?? value ?? ''}
          onValueChange={handleChange}
          onBlur={handleBlur}
        />
      </TextField>
    </div>
  )
}

type ChargeMode = (typeof CHARGE_MODES)[number]['value']
type TierPatch = {
  mode?: ChargeMode
  rate?: number
  limit?: number | null
}
type StandardRow = StandardPlan['rows'][number]

function StandardTierRow({
  row,
  onUpdate,
  onRemove
}: {
  row: StandardRow
  onUpdate: (patch: TierPatch) => void
  onRemove?: () => void
}) {
  const bonus = 'bonus' in row

  function changeMode(mode: ChargeMode) {
    onUpdate({ mode })
  }

  return (
    <div className="pkg27-std-tier">
      <div className="pkg27-std-tier-heading">
        <span className="pkg27-std-tier-label">{row.label}</span>
        <ChipGroup
          items={CHARGE_MODES}
          value={bonus ? 'bonus' : 'discount'}
          aria-label={`${row.label} 충전 방식`}
          onValueChange={changeMode}
        />
        {onRemove && (
          <Button size="sm" variant="ghost" aria-label={`${row.label} 삭제`} onClick={onRemove}>
            삭제
          </Button>
        )}
      </div>
      <ChargeField row={row} field="rate" onUpdate={onUpdate} />
      <ChargeField row={row} field="limit" onUpdate={onUpdate} />
      <div className="pkg27-std-stat">
        <span className="pkg27-std-stat-label">{bonus ? '충전 금액' : '적용 금액'}</span>
        <span className="pkg27-std-stat-value">{formatWon(row.applied)}</span>
      </div>
      <div className="pkg27-std-stat">
        <span className="pkg27-std-stat-label">
          {bonus
            ? `실질 할인 ${formatNumber(effectiveDiscount(row) * 100, { maximumFractionDigits: 2 })}%`
            : '할인 금액'}
        </span>
        <span
          className="pkg27-std-stat-value"
          data-emphasis={row.saved > 0 ? 'success' : undefined}
        >
          {row.saved > 0 ? `−${formatWon(row.saved)}` : '0원'}
        </span>
      </div>
    </div>
  )
}

export function StandardChargeEditor({
  plan,
  showRemainder,
  onChange,
  onReset
}: {
  plan: StandardPlan
  showRemainder: boolean
  onChange: (tiers: readonly ChargeTierSpec[]) => void
  onReset: () => void
}) {
  const tiers = plan.rows.map(({ applied, saved, ...tier }) => tier)

  function updateTier(index: number, patch: TierPatch) {
    const tier = tiers[index]
    const mode = patch.mode ?? ('bonus' in tier ? 'bonus' : 'discount')
    const rate = patch.rate ?? chargeRate(tier)
    const limit = patch.limit !== undefined ? patch.limit : tier.limit
    const benefit = mode === 'bonus' ? { bonus: rate } : { discount: rate }
    onChange(tiers.with(index, { customId: tier.customId, label: tier.label, limit, ...benefit }))
  }

  function addTier() {
    const customId = (tiers.at(-1)?.customId ?? 0) + 1

    onChange([...tiers, { customId, label: `직접 입력 ${customId}`, discount: 0, limit: null }])
  }

  return (
    <div className="pkg27-std-body">
      <div className="pkg27-std-head">
        <span className="text-xs text-fg-subtle">높은 할인율 우선</span>
        {tiers.length > 0 && (
          <Button size="sm" variant="ghost" onClick={onReset}>
            초기화
          </Button>
        )}
      </div>

      <div className="pkg27-std-tiers">
        {plan.rows.map((row, index) => {
          function handleUpdate(patch: TierPatch) {
            updateTier(index, patch)
          }

          function handleRemove() {
            onChange(tiers.filter((_, current) => current !== index))
          }

          return (
            <StandardTierRow
              key={row.label}
              row={row}
              onUpdate={handleUpdate}
              onRemove={row.customId !== undefined ? handleRemove : undefined}
            />
          )
        })}
        <div>
          <Button size="sm" onClick={addTier}>
            할인 추가
          </Button>
        </div>
      </div>
      {showRemainder && (
        <div className="pkg27-std-remainder">
          <span className="text-fg-muted">정가 충전 (0%)</span>
          <strong className="font-semibold text-fg">{formatWon(plan.remainder)}</strong>
        </div>
      )}
    </div>
  )
}

export function SettingsAccordion({
  title,
  summary,
  children
}: {
  title: string
  summary: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)

  return (
    <div className="pkg27-std-panel">
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger className="pkg27-std-toggle focus-ring-inset">
          <span className="pkg27-std-toggle-title">{title}</span>
          <span className="pkg27-std-toggle-meta">
            {summary}
            <MotionChevron variant="flip" className="size-icon-sm" aria-hidden="true" />
          </span>
        </Collapsible.Trigger>

        <Collapsible.Panel keepMounted inert={!open}>
          {children}
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  )
}

export function StandardChargePanel({
  plan,
  children
}: {
  plan: StandardPlan
  children: ReactNode
}) {
  return (
    <SettingsAccordion
      title="충전 할인 설정"
      summary={plan.rows.map((row) => (
        <span key={row.label} className="badge pkg27-badge-neutral num">
          {formatTierSummary(row)}
        </span>
      ))}
    >
      {children}
    </SettingsAccordion>
  )
}
