import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Checkbox,
  CheckIcon,
  ChipGroup,
  Collapsible,
  DataTable,
  MotionChevron,
  TableScroll,
  TextField,
  TextFieldLabel,
  TextFieldNumericInput,
  useDataTable
} from '@dfragon/ui'
import { useMemo, useState } from 'react'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  type AccountPlan,
  type NaverAccount,
  type NaverOptions,
  type NaverPlan,
  naverCoupons,
  type PaymentMethod
} from './naver-charge'
import type { ChargeTierSpec } from './package-types'
import { StandardChargeEditor } from './StandardChargePanel'

const ACCOUNT_COUNT_ITEMS = [
  { value: '1', label: '1개 (단독)' },
  { value: '2', label: '2개' },
  { value: '3', label: '3개' }
] as const

const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  money: 'Npay 머니',
  points: 'Npay 포인트',
  culture: '컬쳐캐쉬 → Npay 포인트'
}

const ALL_COUPON_MINIMUMS = naverCoupons.map((coupon) => coupon.minimum)

function formatWon(amount: number) {
  return `${formatNumber(amount)}원`
}

function accountLabel(index: number) {
  if (index === 0) {
    return '본계정'
  }

  return `부계정 ${index}`
}

function formatGifts(gifts: readonly { value: number; count: number }[]) {
  if (gifts.length === 0) {
    return '없음'
  }

  return gifts.map(({ value, count }) => `${formatNumber(value)}원권 × ${count}`).join(', ')
}

function formatAccountGiftCell(
  index: number,
  received: number,
  gifts: readonly { value: number; count: number }[]
) {
  if (index === 0) {
    if (received > 0) {
      return `${formatWon(received)} 수령 후 구매`
    }

    return '본계정 직접 구매'
  }

  return formatGifts(gifts)
}

function Transfers({ transfers }: { transfers: AccountPlan['transfers'] }) {
  if (transfers.length === 0) {
    return MISSING_VALUE
  }

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {transfers.map(({ amount, discount }, index) => (
        <span key={index} className="inline-flex items-center gap-1 whitespace-nowrap">
          {formatWon(amount)}
          {discount > 0 ? (
            <span className="badge pkg27-badge-success">−{formatWon(discount)}</span>
          ) : (
            <span className="text-xs text-fg-subtle">쿠폰 없음</span>
          )}
        </span>
      ))}
    </div>
  )
}

function RateInput({
  label,
  value,
  max,
  onChange
}: {
  label: string
  value: number
  max: number
  onChange: (next: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && draft !== '' && Number(draft) !== value

  function handleChange(raw: string, valid: boolean) {
    setDraft(raw)

    if (raw !== '' && valid) {
      onChange(Number(raw))
    }
  }

  function handleBlur() {
    setDraft(null)
  }

  return (
    <div className="pkg27-naver-field">
      <TextField size="sm" invalid={invalid}>
        <TextFieldLabel>{label}</TextFieldLabel>
        <TextFieldNumericInput
          decimal
          min={0}
          max={max}
          step={0.1}
          value={draft ?? value}
          onValueChange={handleChange}
          onBlur={handleBlur}
        />
      </TextField>
    </div>
  )
}

function GiftLimitInput({
  accountIndex,
  giftLimit,
  onChange
}: {
  accountIndex: number
  giftLimit: number | null
  onChange: (next: number | null) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const isUnlimited = giftLimit === null
  const invalid = draft !== null && draft !== '' && Number(draft) !== giftLimit

  function handleUnlimitedChange(checked: boolean) {
    setDraft(null)

    if (checked) {
      onChange(null)

      return
    }

    onChange(0)
  }

  function handleValueChange(raw: string, valid: boolean) {
    setDraft(raw)

    if (raw === '') {
      onChange(0)

      return
    }

    if (valid) {
      onChange(Number(raw))
    }
  }

  function handleBlur() {
    setDraft(null)
  }

  const label = `${accountLabel(accountIndex)} 선물 한도 (원)`
  const displayValue = draft ?? (giftLimit !== null ? giftLimit : '')

  return (
    <div className="pkg27-gift-limit">
      <label className="pkg27-inline-check">
        <Checkbox checked={isUnlimited} onCheckedChange={handleUnlimitedChange} />
        <span>선물 한도 미적용</span>
      </label>
      <div className="pkg27-gift-limit-input">
        <TextField size="sm" invalid={invalid} disabled={isUnlimited}>
          <TextFieldNumericInput
            aria-label={label}
            min={0}
            step={1}
            placeholder={isUnlimited ? '한도 미적용' : '한도 (원)'}
            value={displayValue}
            onValueChange={handleValueChange}
            onBlur={handleBlur}
          />
        </TextField>
      </div>
    </div>
  )
}

function CouponAccountCard({
  index,
  account,
  onChangeAccount
}: {
  index: number
  account: NaverAccount
  onChangeAccount: (index: number, next: NaverAccount) => void
}) {
  const selected = new Set(account.coupons)

  function handleGiftLimitChange(giftLimit: number | null) {
    onChangeAccount(index, { ...account, giftLimit })
  }

  return (
    <div className="pkg27-account-card">
      <div className="pkg27-item-title-row">
        <span className="font-semibold text-fg">{accountLabel(index)}</span>
        <span className="badge pkg27-badge-neutral num">
          {formatNumber(account.coupons.length)}/{formatNumber(naverCoupons.length)}장
        </span>
      </div>

      {index > 0 && (
        <GiftLimitInput
          accountIndex={index}
          giftLimit={account.giftLimit}
          onChange={handleGiftLimitChange}
        />
      )}

      <div className="pkg27-coupon-grid">
        {naverCoupons.map((coupon) => {
          const checked = selected.has(coupon.minimum)

          function handleToggle(nextChecked: boolean) {
            const coupons = nextChecked
              ? [...account.coupons, coupon.minimum]
              : account.coupons.filter((minimum) => minimum !== coupon.minimum)

            onChangeAccount(index, { ...account, coupons })
          }

          return (
            <label
              key={coupon.minimum}
              className="pkg27-coupon-item"
              data-checked={checked || undefined}
            >
              <Checkbox checked={checked} onCheckedChange={handleToggle} />
              <span className="pkg27-coupon-text">
                <span className="num text-xs text-fg">{formatNumber(coupon.minimum)}원</span>
                <span
                  className={checked ? 'num text-xs text-fg-success' : 'num text-xs text-fg-subtle'}
                >
                  −{formatNumber(coupon.discount)}원
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

type MethodRow = Readonly<{
  method: PaymentMethod
  label: string
  basis: string
  payment: number
  reward: number
}>

function MethodComparisonTable({
  options,
  plan,
  onSelectMethod
}: {
  options: NaverOptions
  plan: NaverPlan
  onSelectMethod: (method: PaymentMethod) => void
}) {
  const rows = useMemo<readonly MethodRow[]>(
    () => [
      {
        method: 'money',
        label: PAYMENT_METHOD_LABELS.money,
        basis: `예상 적립 ${formatNumber(options.moneyReward)}%`,
        payment: plan.methods.money.payment,
        reward: plan.methods.money.reward
      },
      {
        method: 'points',
        label: PAYMENT_METHOD_LABELS.points,
        basis: `예상 적립 ${formatNumber(options.pointsReward)}%`,
        payment: plan.methods.points.payment,
        reward: plan.methods.points.reward
      },
      {
        method: 'culture',
        label: PAYMENT_METHOD_LABELS.culture,
        basis:
          options.pointsReward > 0
            ? `매입 할인 ${formatNumber(options.purchaseDiscount)}%, 전환 차감 ${formatNumber(options.conversionFee)}%, 적립 ${formatNumber(options.pointsReward)}%`
            : `매입 할인 ${formatNumber(options.purchaseDiscount)}%, 전환 차감 ${formatNumber(options.conversionFee)}%`,
        payment: plan.methods.culture.payment,
        reward: plan.methods.culture.reward
      }
    ],
    [
      options.conversionFee,
      options.moneyReward,
      options.pointsReward,
      options.purchaseDiscount,
      plan.methods
    ]
  )

  const columns = useMemo(
    () => [
      {
        id: 'method',
        header: <th scope="col">결제 수단</th>,
        cell: (row: MethodRow) => {
          const isSelected = row.method === options.method

          function handleSelect() {
            onSelectMethod(row.method)
          }

          return (
            <th scope="row" className="text-left font-normal">
              <div className="pkg27-route-cell">
                <span className="pkg27-item-name">{row.label}</span>
                <button
                  type="button"
                  className="pkg27-route-pick focus-ring"
                  aria-pressed={isSelected}
                  onClick={handleSelect}
                >
                  {isSelected && <CheckIcon className="size-icon-sm" aria-hidden="true" />}
                  {isSelected ? '선택됨' : '선택'}
                </button>
              </div>
            </th>
          )
        }
      },
      {
        id: 'basis',
        header: <th scope="col">적용 조건</th>,
        cell: (row: MethodRow) => (
          <td data-label="적용 조건" data-col="basis" className="text-fg-muted">
            {row.basis}
          </td>
        )
      },
      {
        id: 'payment',
        header: (
          <th scope="col" className="table-num">
            현금 결제액
          </th>
        ),
        cell: (row: MethodRow) => (
          <td className="table-num font-semibold" data-label="현금 결제액">
            {formatWon(row.payment)}
          </td>
        )
      },
      {
        id: 'reward',
        header: (
          <th scope="col" className="table-num">
            예상 적립
          </th>
        ),
        cell: (row: MethodRow) => (
          <td className="table-num" data-label="예상 적립">
            {row.reward > 0 ? (
              <span className="text-fg-success">+{formatWon(row.reward)}</span>
            ) : (
              <span className="text-fg-subtle">0원</span>
            )}
          </td>
        )
      }
    ],
    [onSelectMethod, options.method]
  )

  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.method,
    columns,
    enableRowSelection: true,
    rowSelection: { [options.method]: true }
  })

  return (
    <div className="pkg27-table" data-layout="naver-methods">
      <TableScroll>
        <DataTable table={table} wrap aria-label="결제 수단별 비용과 예상 적립 비교" />
      </TableScroll>
    </div>
  )
}

type AccountPlanRow = Readonly<{
  index: number
  giftLimit: number | null
  plan: AccountPlan
}>

function AccountAllocationTable({
  options,
  plan,
  showGiftAllocation
}: {
  options: NaverOptions
  plan: NaverPlan
  showGiftAllocation: boolean
}) {
  const received = plan.accounts.slice(1).reduce((sum, account) => sum + account.sera, 0)
  const rows = useMemo<readonly AccountPlanRow[]>(
    () =>
      plan.accounts.map((accountPlan, index) => ({
        index,
        giftLimit: options.accounts[index]?.giftLimit ?? null,
        plan: accountPlan
      })),
    [options.accounts, plan.accounts]
  )

  const columns = useMemo(
    () => [
      {
        id: 'account',
        header: <th scope="col">계정</th>,
        cell: (row: AccountPlanRow) => (
          <th scope="row" className="text-left font-normal">
            <div className="pkg27-item-title-row">
              <span className="pkg27-item-name">{accountLabel(row.index)}</span>
              {row.index > 0 && row.giftLimit !== null && (
                <span className="badge pkg27-badge-neutral num">
                  한도 {formatWon(row.giftLimit)}
                </span>
              )}
            </div>
          </th>
        )
      },
      {
        id: 'sera',
        header: (
          <th scope="col" className="table-num">
            전환 세라
          </th>
        ),
        cell: (row: AccountPlanRow) => (
          <td className="table-num" data-label="전환 세라">
            {formatNumber(row.plan.sera)}세라
          </td>
        )
      },
      {
        id: 'transfers',
        header: <th scope="col">건별 전환액 (쿠폰 할인)</th>,
        cell: (row: AccountPlanRow) => (
          <td
            data-label="건별 전환액 (쿠폰 할인)"
            data-col="transfers"
            className="num text-fg-muted"
          >
            <Transfers transfers={row.plan.transfers} />
          </td>
        )
      },
      {
        id: 'discount',
        header: (
          <th scope="col" className="table-num">
            쿠폰 할인
          </th>
        ),
        cell: (row: AccountPlanRow) => (
          <td className="table-num" data-label="쿠폰 할인">
            {row.plan.discount > 0 ? (
              <span className="text-fg-success">−{formatWon(row.plan.discount)}</span>
            ) : (
              <span className="text-fg-subtle">0원</span>
            )}
          </td>
        )
      },
      {
        id: 'gameCash',
        header: (
          <th scope="col" className="table-num">
            필요 게임캐쉬
          </th>
        ),
        cell: (row: AccountPlanRow) => (
          <td className="table-num font-semibold" data-label="필요 게임캐쉬">
            {formatWon(row.plan.gameCash)}
          </td>
        )
      },
      {
        id: 'gifts',
        header: <th scope="col">세라상품권 선물</th>,
        cell: (row: AccountPlanRow) => (
          <td data-label="세라상품권 선물" data-col="gifts" className="num text-fg-muted">
            {formatAccountGiftCell(row.index, received, row.plan.gifts)}
          </td>
        )
      }
    ],
    [received]
  )

  const table = useDataTable({
    data: rows,
    getRowId: (row) => String(row.index),
    columns: showGiftAllocation ? columns : columns.filter((column) => column.id !== 'gifts')
  })

  return (
    <div className="pkg27-table" data-layout="naver-accounts">
      <TableScroll>
        <DataTable
          table={table}
          wrap
          aria-label={showGiftAllocation ? '계정별 전환과 선물 배분' : '전환 조건'}
        />
      </TableScroll>
    </div>
  )
}

type NaverControls = {
  options: NaverOptions
  onChange: (next: NaverOptions) => void
}

type ChargeProps = NaverControls & { plan: NaverPlan }

export function NaverAccountCount({ options, onChange }: NaverControls) {
  function handleCountChange(value: string) {
    onChange({ ...options, count: Number(value) })
  }

  return (
    <div className="pkg27-route-bar">
      <span className="pkg27-route-label">참여 ID</span>
      <ChipGroup
        items={ACCOUNT_COUNT_ITEMS}
        value={String(options.count)}
        aria-label="참여 ID 수"
        onValueChange={handleCountChange}
      />
    </div>
  )
}

export function NaverCoupons({ options, onChange }: NaverControls) {
  const activeAccounts = options.accounts.slice(0, options.count)
  function handleAccountChange(index: number, nextAccount: NaverAccount) {
    const accounts = options.accounts.map((account, current) =>
      current === index ? nextAccount : account
    )

    onChange({ ...options, accounts })
  }

  function handleSelectAllIds() {
    const accounts = options.accounts.map((account, index) =>
      index < options.count ? { ...account, coupons: [...ALL_COUPON_MINIMUMS] } : account
    )

    onChange({ ...options, accounts })
  }

  function handleClearAllIds() {
    const accounts = options.accounts.map((account, index) =>
      index < options.count ? { ...account, coupons: [] } : account
    )

    onChange({ ...options, accounts })
  }

  return (
    <div className="pkg27-naver-subsection">
      <div className="pkg27-toolbar">
        <div className="grid gap-1">
          <span className="font-semibold text-fg">네이버 쿠폰 사용</span>
          {options.count > 1 && (
            <span className="text-xs text-fg-warning">
              네이버 계정 간 선물 가능 가정, 전환 세라 선물 제한 및 상품권 한도 확인 필요
            </span>
          )}
        </div>
        <div className="pkg27-account-actions">
          <Button size="sm" onClick={handleSelectAllIds}>
            모든 쿠폰 선택
          </Button>
          <Button size="sm" variant="ghost" onClick={handleClearAllIds}>
            모두 해제
          </Button>
        </div>
      </div>
      <div className="pkg27-account-list">
        {activeAccounts.map((account, index) => (
          <CouponAccountCard
            key={index}
            index={index}
            account={account}
            onChangeAccount={handleAccountChange}
          />
        ))}
      </div>
    </div>
  )
}

export function NaverPaymentOptions({ options, plan, onChange }: ChargeProps) {
  function handleTiersChange(tiers: readonly ChargeTierSpec[]) {
    onChange({ ...options, tiers })
  }

  function resetTiers() {
    handleTiersChange([])
  }

  function handleMethodChange(method: PaymentMethod) {
    onChange({ ...options, method })
  }
  function handleMoneyRewardChange(moneyReward: number) {
    onChange({ ...options, moneyReward })
  }

  function handlePointsRewardChange(pointsReward: number) {
    onChange({ ...options, pointsReward })
  }

  function handlePurchaseDiscountChange(purchaseDiscount: number) {
    onChange({ ...options, purchaseDiscount })
  }

  function handleConversionFeeChange(conversionFee: number) {
    onChange({ ...options, conversionFee })
  }

  return (
    <div className="pkg27-naver-subsection">
      <StandardChargeEditor
        plan={plan.charge}
        showRemainder={false}
        onChange={handleTiersChange}
        onReset={resetTiers}
      />
      <div className="pkg27-toolbar">
        <span className="font-semibold text-fg">결제 수단, 적립률 비교</span>
        <span className="text-xs text-fg-subtle">예상 적립 제외 금액 기준</span>
      </div>
      <div className="pkg27-rate-grid">
        <RateInput
          label="머니 적립률 (최대 2.5%)"
          value={options.moneyReward}
          max={2.5}
          onChange={handleMoneyRewardChange}
        />
        <RateInput
          label="포인트 적립률 (최대 1%)"
          value={options.pointsReward}
          max={1}
          onChange={handlePointsRewardChange}
        />
        <RateInput
          label="상품권 매입 할인율 (%)"
          value={options.purchaseDiscount}
          max={99}
          onChange={handlePurchaseDiscountChange}
        />
        <RateInput
          label="컬쳐캐쉬 전환 차감률 (%)"
          value={options.conversionFee}
          max={99}
          onChange={handleConversionFeeChange}
        />
      </div>
      <MethodComparisonTable options={options} plan={plan} onSelectMethod={handleMethodChange} />
    </div>
  )
}

export function NaverChargePanel({
  options,
  plan,
  onChange,
  mobile,
  showGiftAllocation
}: ChargeProps & { mobile: boolean; showGiftAllocation: boolean }) {
  const [detailsOpen, setDetailsOpen] = useState(!mobile)
  const activeAccounts = options.accounts.slice(0, options.count)
  const totalSelectedCoupons = activeAccounts.reduce(
    (sum, account) => sum + account.coupons.length,
    0
  )
  const activeMethod = plan.methods[options.method]
  const singleAccountTitle = mobile ? '건별 전환액 (쿠폰 할인)' : '네이버 계정 충전 조건'
  const multipleAccountsTitle = mobile ? '계정별 전환과 선물' : '쿠폰 선택과 계정별 배분'

  return (
    <div className="pkg27-naver-panel" aria-label="네이버 계정 충전 조건">
      {mobile && (
        <div className="pkg27-toolbar px-3 py-2 text-xs">
          <strong className="font-semibold">네이버 계정</strong>
          <span className="text-fg-muted">{PAYMENT_METHOD_LABELS[options.method]}</span>
        </div>
      )}

      <dl className="pkg27-naver-metrics" aria-live="polite">
        <div className="pkg27-naver-metric">
          <dt className="pkg27-kpi-label">필요 게임캐쉬</dt>
          <dd className="pkg27-naver-metric-value">{formatWon(plan.gameCash)}</dd>
        </div>
        <div
          className="pkg27-naver-metric"
          data-emphasis={plan.discount > 0 ? 'success' : undefined}
        >
          <dt className="pkg27-kpi-label">쿠폰 할인</dt>
          <dd className="pkg27-naver-metric-value">
            {plan.discount > 0 ? `−${formatWon(plan.discount)}` : '0원'}
          </dd>
        </div>
        <div className="pkg27-naver-metric">
          <dt className="pkg27-kpi-label">전환 후 잔여 세라</dt>
          <dd className="pkg27-naver-metric-value">{formatNumber(plan.surplus)}세라</dd>
        </div>
        <div
          className="pkg27-naver-metric"
          data-emphasis={activeMethod.reward > 0 ? 'success' : undefined}
        >
          <dt className="pkg27-kpi-label">예상 적립 (별도)</dt>
          <dd className="pkg27-naver-metric-value">
            {activeMethod.reward > 0 ? `+${formatWon(activeMethod.reward)}` : '0원'}
          </dd>
        </div>
      </dl>

      <Collapsible.Root open={detailsOpen} onOpenChange={setDetailsOpen}>
        <Collapsible.Trigger className="pkg27-naver-toggle focus-ring-inset">
          <span className="pkg27-naver-toggle-title">
            {showGiftAllocation ? multipleAccountsTitle : singleAccountTitle}
          </span>
          <span className="pkg27-naver-toggle-meta">
            <span className="badge pkg27-badge-neutral num">
              쿠폰 {formatNumber(totalSelectedCoupons)}장
            </span>
            {showGiftAllocation && (
              <span className="badge pkg27-badge-neutral num">
                ID {formatNumber(options.count)}개
              </span>
            )}
            <MotionChevron variant="flip" className="size-icon-sm" aria-hidden="true" />
          </span>
        </Collapsible.Trigger>

        <Collapsible.Panel keepMounted inert={!detailsOpen}>
          <div className="pkg27-naver-details">
            {!mobile && <NaverCoupons options={options} onChange={onChange} />}

            {!mobile && <NaverPaymentOptions options={options} plan={plan} onChange={onChange} />}

            <div className="pkg27-naver-subsection">
              <div className="pkg27-toolbar">
                <span className="font-semibold text-fg">
                  {showGiftAllocation ? '계정별 전환, 선물 배분' : '전환 조건'}
                </span>
                <span className="num text-xs text-fg-muted">
                  1회 최대 100,000원
                  {showGiftAllocation && ', 세라상품권 50,000 / 30,000 / 10,000 / 5,000원권'}
                </span>
              </div>
              <AccountAllocationTable
                options={options}
                plan={plan}
                showGiftAllocation={showGiftAllocation}
              />
            </div>
          </div>
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  )
}
