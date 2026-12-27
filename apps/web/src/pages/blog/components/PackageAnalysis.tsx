import {
  Button,
  ChipGroup,
  DataTable,
  StatusChip,
  Switch,
  TableScroll,
  TextField,
  TextFieldInput,
  TextFieldLabel,
  useDataTable
} from '@dfragon/ui'
import { type ChangeEvent, type ReactNode, useState } from 'react'
import { defaultInputs, type ChargeTier, type Prices } from '#pages/blog/calculator'
import type { Controls } from '#pages/blog/hooks/useAnalysisSections'
import type { usePackagePrices } from '#pages/blog/hooks/usePackagePrices'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import { PackageItem } from './PackageItem'
import './package-analysis.css'

type AnalysisRow = [ReactNode, ...ReactNode[]]

function AnalysisTable({
  section,
  headers,
  rows
}: {
  section: string
  headers: string[]
  rows: AnalysisRow[]
}) {
  const columns = headers.map((label, index) => ({
    id: label,
    header: (
      <th scope="col" className={index === 0 ? undefined : 'table-num'}>
        {label}
      </th>
    ),
    cell: (row: AnalysisRow) =>
      index === 0 ? (
        <th scope="row" className="text-left font-normal">
          {row[0]}
        </th>
      ) : (
        <td className="table-num" data-label={label}>
          {row[index]}
        </td>
      )
  }))

  const table = useDataTable({
    data: rows,
    getRowId: (_, index) => String(index),
    columns
  })

  return (
    <div className="package-analysis">
      <TableScroll>
        <DataTable table={table} aria-labelledby={section} />
      </TableScroll>
    </div>
  )
}

function won(amount: number) {
  return amount.toLocaleString('ko-KR') + '원'
}

function CostChange({ before, after }: { before: number; after: number }) {
  const { text } = valueDelta({ baseline: before, simulated: after })

  if (after === before) {
    return <span className="text-fg-muted">{text}원</span>
  }

  return <span className={after < before ? 'text-fg-success' : 'text-fg-danger'}>{text}원</span>
}

const states = {
  success: <StatusChip tone="success">조회 완료</StatusChip>,
  loading: (
    <StatusChip tone="signal" busy>
      조회 중
    </StatusChip>
  ),
  partial: <StatusChip tone="warning">부분 실패</StatusChip>,
  failure: <StatusChip tone="danger">전체 실패</StatusChip>,
  ended: <StatusChip tone="neutral">판매 종료</StatusChip>
}

function Amount({
  editing,
  label,
  value,
  onChange,
  caption = false,
  prefix = '',
  min = 0,
  max = 999_999_999,
  percent = false,
  edited = false
}: {
  editing: Controls['editing']
  label: string
  value: number
  onChange: (amount: number) => void
  caption?: boolean
  prefix?: string
  min?: number
  max?: number
  percent?: boolean
  edited?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && draft !== '' && Number(draft) !== value

  function change(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget
    const amount = field.valueAsNumber
    const validUnit = percent
      ? Math.round(amount * 100) / 100 === amount
      : Number.isSafeInteger(amount)

    setDraft(field.value)

    if (validUnit && field.validity.valid) {
      onChange(amount)
    }
  }

  function finish() {
    if (invalid || draft === '') {
      editing.cancel()
    }

    setDraft(null)
  }

  return (
    <div className="package-amount" data-edited={edited || undefined}>
      <TextField size="sm" invalid={invalid}>
        {caption && (
          <TextFieldLabel>
            {prefix && <span className="sr-only">{prefix}</span>}
            {label}
          </TextFieldLabel>
        )}
        <TextFieldInput
          type="number"
          inputMode={percent ? 'decimal' : 'numeric'}
          aria-label={prefix + label}
          min={min}
          max={max}
          step={percent ? 0.01 : 1}
          value={draft ?? value}
          onChange={change}
          onFocus={editing.start}
          onBlur={finish}
        />
      </TextField>
    </div>
  )
}

function Totals({ values }: { values: [string, string][] }) {
  return (
    <dl className="package-summary" aria-live="polite">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-fg-muted">{label}</dt>
          <dd className="m-0 font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function ChargeInputs({ editing, input, update, charge }: Controls) {
  function add() {
    const id = (input.tiers.at(-1)?.id ?? 0) + 1
    const tiers = [...input.tiers, { id, discount: 0, limit: charge.remainder }]
    update({ tiers })
  }

  function row(tier: ChargeTier, index: number) {
    const label = index + 1 + '구간'
    const allocation = charge.allocations.get(tier.id)

    function change(patch: Partial<Pick<ChargeTier, 'discount' | 'limit'>>) {
      const tiers = input.tiers.map((entry) =>
        entry.id === tier.id ? { ...entry, ...patch } : entry
      )

      update({ tiers })
    }

    function discount(value: number) {
      change({ discount: value })
    }

    function limit(value: number) {
      change({ limit: value })
    }

    function remove() {
      const tiers = input.tiers.filter((entry) => entry.id !== tier.id)
      update({ tiers })
    }

    return (
      <div className="package-tier" key={tier.id}>
        <strong>{label}</strong>
        <Amount
          editing={editing}
          prefix={label + ' '}
          label="할인율 (%)"
          caption
          value={tier.discount}
          percent
          max={100}
          onChange={discount}
        />
        <Amount
          editing={editing}
          prefix={label + ' '}
          label="충전 한도 (원)"
          caption
          value={tier.limit}
          onChange={limit}
        />
        <span>
          <span>적용 금액</span>
          {won(allocation?.applied ?? 0)}
        </span>
        <span>
          <span>결제액</span>
          {won(allocation?.paid ?? 0)}
        </span>
        <Button variant="ghost" size="sm" aria-label={label + ' 삭제'} onClick={remove}>
          삭제
        </Button>
      </div>
    )
  }

  return (
    <div className="package-charges">
      <div className="package-toolbar">
        <strong>캐시 충전</strong>
        <Button size="sm" onClick={add}>
          구간 추가
        </Button>
      </div>
      {input.tiers.map(row)}
      <div className="package-toolbar package-remainder">
        <span>정가 충전 (0%)</span>
        <strong>{won(charge.remainder)}</strong>
      </div>
      <div className="package-toolbar">
        <span>
          실효 평균 할인율 <strong>{charge.effectiveDiscount}%</strong>
        </span>
        <span>
          총 할인액 <strong>{won(charge.saved)}</strong>
        </span>
      </div>
    </div>
  )
}

export function PurchaseSummary(controls: Controls) {
  const { editing, input, active, update, reset, changeRoute } = controls

  function rate(value: number) {
    update({ rate: value })
  }

  function fee(value: number) {
    update({ fee: value })
  }

  return (
    <>
      <Totals
        values={[
          ['정가 (0%)', won(active.listPrice)],
          ['실결제액', won(active.payment)],
          ['순회수 골드', active.netGold.toLocaleString('ko-KR')],
          ['실질 부담액', won(active.cost)]
        ]}
      />
      <ChargeInputs {...controls} />
      <div className="package-toolbar">
        <strong>계산 기준</strong>
        {active.rounds.some((round) => round.edited) && (
          <span className="text-xs text-signal">회차별 이득 직접 입력</span>
        )}
        <Button size="sm" onClick={reset}>
          기본값 복원
        </Button>
      </div>
      <div className="package-settings">
        <Amount
          editing={editing}
          label="100만 골드당 기준 원화 (원)"
          caption
          value={input.rate}
          min={1}
          max={99_999}
          onChange={rate}
        />
        <Amount
          editing={editing}
          label="경매장 수수료율 (%)"
          caption
          value={input.fee}
          percent
          max={100}
          onChange={fee}
        />
      </div>
      <div className="package-toolbar">
        <span className="text-xs text-fg-muted">판매 경로</span>
        <ChipGroup
          items={controls.article.routes}
          value={input.route}
          aria-label="판매 경로"
          onValueChange={changeRoute}
        />
      </div>
    </>
  )
}

export function Market({ article, editing, input, applyPrices, editPrice }: Controls) {
  function applyLowestPrices() {
    applyPrices(defaultInputs(article).prices)
  }

  function applySoldPrices() {
    const prices: Prices = {}

    for (const { marketId, sold } of article.market) {
      if (sold === null) {
        return
      }

      prices[marketId] = Math.round(sold)
    }

    applyPrices(prices)
  }

  const rows = article.market.map<AnalysisRow>(({ marketId: id, item, label, lowest, sold }) => {
    function edit(value: number) {
      editPrice(id, value)
    }

    return [
      <PackageItem key={id} item={item} label={label} />,
      goldText(lowest),
      sold !== null ? goldText(Math.round(sold)) : MISSING_VALUE,
      <Amount
        editing={editing}
        key="price"
        label={label + ' 판매 희망가 (골드)'}
        value={input.prices[id]}
        onChange={edit}
      />
    ]
  })

  return (
    <>
      <div className="package-toolbar">
        <span className="text-xs text-fg-muted">단위 골드</span>
        <div className="flex gap-2">
          <Button size="sm" onClick={applyLowestPrices}>
            최저가 적용
          </Button>
          <Button
            size="sm"
            disabled={article.market.some(({ sold }) => sold === null)}
            onClick={applySoldPrices}
          >
            최근 거래가 적용
          </Button>
        </div>
      </div>
      <AnalysisTable
        section="market"
        headers={['구성품', '최저 등록가', '최근 거래가', '판매 희망가 (골드)']}
        rows={rows}
      />
    </>
  )
}

export function Routes({ routes }: Controls) {
  const rows = routes.map<AnalysisRow>(({ label, value, item, netGold, rate, cost }) => [
    <PackageItem key={value} item={item} label={label} />,
    netGold.toLocaleString('ko-KR'),
    rate !== null
      ? (rate / 100).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '%'
      : MISSING_VALUE,
    won(cost)
  ])

  return (
    <AnalysisTable
      section="routes"
      headers={['판매 경로', '순회수 골드', '판매 기준 회수율', '부담액 (직접 입력 반영)']}
      rows={rows}
    />
  )
}

export function Rounds({ article, editing, input, active, editBenefits }: Controls) {
  const edits = input.benefits[input.route] ?? {}
  const count = Object.keys(edits).length

  function restore() {
    editBenefits({})
  }

  const rows = active.rounds.map<AnalysisRow>(
    ({ purchase, payment, paidTotal, benefit, cost, cumulative, edited }) => {
      const label = purchase + '회'

      function edit(value: number) {
        editBenefits({ ...edits, [purchase]: value })
      }

      return [
        <PackageItem key={label} item={article.purchaseItems[purchase - 1]} label={label} />,
        <span key="payment" className="package-paid">
          {won(payment)}
          <span className="text-xs text-fg-muted">누적 {won(paidTotal)}</span>
        </span>,
        <Amount
          editing={editing}
          key="benefit"
          label={label + ' 이득 (원)'}
          value={benefit}
          max={9_999_999_999}
          edited={edited}
          onChange={edit}
        />,
        <CostChange key="cost" before={0} after={cost} />,
        won(cumulative)
      ]
    }
  )

  return (
    <>
      <div className="package-toolbar">
        <strong>{active.label}</strong>
        <div className="flex items-center gap-2">
          {count > 0 && <span className="text-xs text-signal">직접 입력 {count}건</span>}
          <Button size="sm" disabled={count === 0} onClick={restore}>
            자동 계산
          </Button>
        </div>
      </div>
      <AnalysisTable
        section="rounds"
        headers={['회차', '결제액', '− 이득 (원)', '= 순부담액', '누적 부담액']}
        rows={rows}
      />
    </>
  )
}

export function Rewards({ article, editing, input, active, update }: Controls) {
  const rows = article.rewards.map<AnalysisRow>(({ id, item, label }) => {
    const reward = input.rewards[id]

    function edit(gold: number) {
      const rewards = { ...input.rewards, [id]: { ...reward, gold } }
      update({ rewards })
    }

    function toggle(owned: boolean) {
      const rewards = { ...input.rewards, [id]: { ...reward, owned } }
      update({ rewards })
    }

    return [
      <PackageItem key={id} item={item} label={label} />,
      <Amount
        editing={editing}
        key="gold"
        label={label + ' 대체 가치 (골드)'}
        value={reward.gold}
        onChange={edit}
      />,
      <label key="owned" className="package-owned">
        <Switch aria-label={label + ' 이미 보유'} checked={reward.owned} onCheckedChange={toggle} />
        {reward.owned ? '이미 보유' : '필요'}
      </label>
    ]
  })

  return (
    <>
      <AnalysisTable
        section="rewards"
        headers={['종결 보상', '대체 가치 (골드)', '보유 여부']}
        rows={rows}
      />
      <Totals
        values={[
          ['총 대체 가치 (골드)', active.replacement.toLocaleString('ko-KR')],
          ['원화 환산액', won(active.equivalentWon)],
          ['− 실질 부담액', won(active.cost)],
          ['= 실사용 절약액', won(active.savings)]
        ]}
      />
    </>
  )
}

export function LatestPrices({
  latest,
  routes,
  applyPrices
}: Controls & { latest: ReturnType<typeof usePackagePrices> }) {
  const { state, snapshot } = latest
  const available = state === 'success' || state === 'partial'

  function apply() {
    if (latest.state === 'success') {
      applyPrices(latest.listings)
    }
  }

  const rows = routes.map<AnalysisRow>(({ label, value, item, cost, current }) => {
    const route = <PackageItem key={value} item={item} label={label} />

    if (current === null) {
      return [route, won(cost), '조회 실패', MISSING_VALUE]
    }

    return [
      route,
      won(cost),
      won(current),
      <CostChange key="delta" before={cost} after={current} />
    ]
  })

  return (
    <>
      <div className="package-toolbar bg-surface p-3 text-xs text-fg-muted">
        {states[state]}
        {snapshot && (
          <time dateTime={snapshot.fetchedAt}>{formatSeoulFullDateTime(snapshot.fetchedAt)}</time>
        )}
        {state === 'ended' && <span>과거 분석</span>}
      </div>
      {available && (
        <AnalysisTable
          section="latest"
          headers={['실질 부담액', '내 희망가', '최신 시세', '증감']}
          rows={rows}
        />
      )}
      {state === 'success' && (
        <div className="flex justify-end">
          <Button size="sm" variant="primary" onClick={apply}>
            최신 시세를 희망가에 적용
          </Button>
        </div>
      )}
    </>
  )
}
