import { DataTable, StatusChip, TableScroll, useDataTable } from '@dfragon/ui'
import type { ReactNode } from 'react'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import {
  boxes,
  bundle,
  card,
  coin,
  creatureReward,
  PackageItem,
  purchaseItems,
  titleReward
} from './PackageItem'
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
        <td className="table-num">{row[index]}</td>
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

const summary = [
  ['정가', '392,000원'],
  ['실결제액', '352,800원'],
  ['순회수 골드', '3억 2,490만'],
  ['실질 부담액', '27,900원']
]

function PurchaseSummary() {
  return (
    <>
      <dl className="package-summary">
        {summary.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-fg-muted">{label}</dt>
            <dd className="m-0 font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
        <span>코인 교환 카드 90장</span>
        <span>충전 할인 10%</span>
        <span>수수료 5%</span>
        <span>100만 골드당 1,000원</span>
      </div>
    </>
  )
}

const prices = [
  { item: bundle, label: '패키지', lowest: 30_500_000, sold: 30_000_000 },
  { item: boxes.avatar, label: '아바타 상자', lowest: 12_500_000, sold: 12_000_000 },
  { item: boxes.title, label: '칭호 상자', lowest: 8_200_000, sold: 8_000_000 },
  { item: boxes.creature, label: '크리쳐 상자', lowest: 6_300_000, sold: 6_000_000 },
  { item: boxes.aura, label: '오라 상자', lowest: 4_100_000, sold: 4_000_000 },
  { item: boxes.sera, label: '세라 상자', lowest: 2_100_000, sold: 2_000_000 },
  { item: card, label: '실반 멜로디 카드', lowest: 3_850_000, sold: 3_800_000 }
]

const routes = [
  { name: '통판매', item: bundle, gold: 285_000_000, rate: '80.8%', cost: 67_800, current: 67_800 },
  {
    name: '상자 분리 판매',
    item: boxes.avatar,
    gold: 304_000_000,
    rate: '86.2%',
    cost: 48_800,
    current: 52_600
  },
  {
    name: '코인 교환',
    item: coin,
    gold: 324_900_000,
    rate: '92.1%',
    cost: 27_900,
    current: 23_625
  },
  {
    name: '카드 10장 보유',
    item: card,
    gold: 288_800_000,
    rate: '81.9%',
    cost: 64_000,
    current: 60_200
  }
]

const DISCOUNTED_UNIT_PRICE = 35_280
const cumulativeCosts = [6400, 12800, 15590, 18380, 21170, 23960, 26750, 25930, 28720, 27900]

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

export const analysisSections = [
  { id: 'summary', title: '10개 구매 요약', body: <PurchaseSummary /> },
  {
    id: 'market',
    title: '구성품 경매장 시세',
    body: (
      <AnalysisTable
        section="market"
        headers={['구성품', '최저 등록가', '최근 거래가']}
        rows={prices.map(({ item, label, lowest, sold }) => [
          <PackageItem key={label} item={item} label={label} />,
          goldText(lowest) + '골드',
          goldText(sold) + '골드'
        ])}
      />
    )
  },
  {
    id: 'routes',
    title: '판매 경로 비교',
    body: (
      <AnalysisTable
        section="routes"
        headers={['판매 경로', '순회수 골드', '회수율', '실질 부담액']}
        rows={routes.map(({ name, item, gold, rate, cost }) => [
          <PackageItem key={name} item={item} label={name} />,
          goldText(gold),
          rate,
          won(cost)
        ])}
      />
    )
  },
  {
    id: 'rounds',
    title: '회차별 부담액',
    body: (
      <AnalysisTable
        section="rounds"
        headers={['회차', '누적 결제액', '누적 부담액', '직전 대비']}
        rows={cumulativeCosts.map((cost, index) => [
          <PackageItem key={cost} item={purchaseItems[index]} label={index + 1 + '회'} />,
          won((index + 1) * DISCOUNTED_UNIT_PRICE),
          won(cost),
          index === 0 ? (
            MISSING_VALUE
          ) : (
            <CostChange key={cost} before={cumulativeCosts[index - 1]} after={cost} />
          )
        ])}
      />
    )
  },
  {
    id: 'rewards',
    title: '종결 보상 실사용 비교',
    body: (
      <AnalysisTable
        section="rewards"
        headers={['보유 상태', '대체 가치', '절약액', '실사용 비용']}
        rows={[
          [
            <div key="all" className="package-rewards">
              전부 필요
              <span>
                <PackageItem item={titleReward} />
                <PackageItem item={creatureReward} />
              </span>
            </div>,
            '2,300만골드',
            '23,000원',
            '4,900원'
          ],
          [
            <div key="some" className="package-rewards">
              일부 보유
              <span>
                <PackageItem item={creatureReward} />
              </span>
            </div>,
            '850만골드',
            '8,500원',
            '19,400원'
          ]
        ]}
      />
    )
  }
]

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

export type MarketState = keyof typeof states

export function LatestPrices({ state }: { state: MarketState }) {
  const available = state === 'success' || state === 'partial'

  return (
    <>
      <div className="flex items-center justify-between gap-2 bg-surface p-3 text-xs text-fg-muted">
        {states[state]}
        {available && <time dateTime="2026-12-27T15:00:00+09:00">2026-12-27 15:00</time>}
        {state === 'ended' && <span>과거 분석</span>}
      </div>
      {available && (
        <AnalysisTable
          section="latest"
          headers={['실질 부담액', '발행 시점', '현재', '증감']}
          rows={routes.map(({ name, item, cost, current }) => {
            const route = <PackageItem key={name} item={item} label={name} />

            if (state === 'partial' && name === '상자 분리 판매') {
              return [route, won(cost), '조회 실패', MISSING_VALUE]
            }

            return [
              route,
              won(cost),
              won(current),
              <CostChange key={name} before={cost} after={current} />
            ]
          })}
        />
      )}
    </>
  )
}
