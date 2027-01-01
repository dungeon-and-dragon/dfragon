import { PACKAGE_SECTIONS } from '@dfragon/lib/site-posts'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  ChipGroup,
  DataTable,
  ExternalLinkIcon,
  StatusChip,
  Switch,
  TableScroll,
  TextField,
  TextFieldNumericInput,
  useDataTable
} from '@dfragon/ui'
import { type ReactNode, useLayoutEffect, useMemo, useState } from 'react'
import { type BlogPost, type PackageItemData } from '#entities/blog'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import { ItemDetailTooltip, type ItemTooltipDetail } from '#widgets/item-tooltip'
import { computePackage } from './calculate-package'
import { DesktopSettings, DesktopSettingsBar } from './DesktopSettingsBar'
import { defaultNaverOptions, type NaverOptions } from './naver-charge'
import { MobilePackageSettings } from './MobilePackageSettings'
import {
  NaverAccountCount,
  NaverChargePanel,
  NaverCoupons,
  NaverPaymentOptions
} from './NaverChargePanel'
import type {
  ChargeTierSpec,
  ComputedPackage,
  ComputedRound,
  PackageBadgeTone,
  PackageBlogSpec,
  PackageMarketSpec,
  PackageRewardSpec,
  PackageTraitBadge
} from './package-types'
import { SettingsAccordion, StandardChargeEditor, StandardChargePanel } from './StandardChargePanel'
import './package20270101.css'

const BADGE_CLASSES: Readonly<Record<PackageBadgeTone, string>> = {
  neutral: 'badge pkg27-badge-neutral',
  signal: 'badge pkg27-badge-signal',
  warning: 'badge pkg27-badge-warning',
  success: 'badge pkg27-badge-success'
}

type AccountMode = 'standard' | 'naver'

const ACCOUNT_MODE_ITEMS: readonly { value: AccountMode; label: string }[] = [
  { value: 'standard', label: '일반 계정' },
  { value: 'naver', label: '네이버 채널링' }
]

const NAVER_SOURCE_LINKS = [
  {
    label: '1월 쿠폰 행사',
    href: 'https://game.naver.com/coupon/downloadEvent.naver?couponEventNo=2233'
  },
  {
    label: '세라 전환 공지',
    href: 'https://df.nexon.com/community/news/notice/2630224'
  },
  {
    label: '전환세라 FAQ',
    href: 'https://df.game.naver.com/customer/faq?cat1=50&cat2=6'
  },
  {
    label: '네이버 게임캐쉬 한도',
    href: 'https://help.naver.com/service/30021/contents/17802?lang=ko&osType=PC'
  },
  {
    label: '직접 결제 공지',
    href: 'https://game.naver.com/notice/detail.naver?noticeId=388&prevPage=1'
  },
  {
    label: 'Npay 적립 안내',
    href: 'https://help.naver.com/service/30021/contents/17799?lang=ko&osType=PC'
  },
  {
    label: '컬쳐캐쉬 전환',
    href: 'https://www.cultureland.co.kr/conversion/naverpay_bridge.do'
  },
  {
    label: '지류 문화상품권 전환 종료',
    href: 'https://help.naver.com/service/30021/contents/17762?lang=ko&osType=PC'
  }
] as const

function formatWon(amount: number) {
  return `${formatNumber(amount)}원`
}

function recoveredText(round: ComputedRound) {
  if (round.recoveredWon === null) {
    return '미확인'
  }

  return formatWon(round.recoveredWon)
}

function formatGold(amount: number) {
  return `${goldText(amount)} 골드`
}

function UnconfirmedValue() {
  return <span className="pkg27-unconfirmed">미확인</span>
}

function TraitBadge({ badge }: { badge: PackageTraitBadge }) {
  return <span className={BADGE_CLASSES[badge.tone]}>{badge.label}</span>
}

function toTooltipDetail(item: PackageItemData): ItemTooltipDetail {
  const rarity = item.rarity ?? null
  const availableLevel = item.availableLevel ?? null

  return {
    name: item.name,
    rarity,
    typeDetail: item.typeDetail,
    availableLevel,
    status: item.status,
    itemType: null,
    fame: null,
    card: null,
    explain: null,
    flavorText: null
  }
}

function ItemWithTooltip({
  item,
  label,
  detail,
  children
}: {
  item: PackageItemData
  label?: string
  detail?: string
  children?: ReactNode
}) {
  const iconSrc = item.iconUrl

  return (
    <ItemDetailTooltip
      item={toTooltipDetail(item)}
      side={label ? 'top' : 'right'}
      footer={detail && <div className="mt-2 border-t border-line pt-2 text-xs">{detail}</div>}
    >
      <button type="button" className="pkg27-item-trigger focus-ring-inset" aria-label={label}>
        {iconSrc && (
          <ItemIcon
            itemId={null}
            src={iconSrc}
            size="md"
            rarity={itemRarityOfGrade(item.rarity ?? null)}
          />
        )}
        {iconSrc ? children : (label ?? children ?? item.name)}
      </button>
    </ItemDetailTooltip>
  )
}

function RoundCostValue({
  cost,
  cumulative = false
}: {
  cost: number | null
  cumulative?: boolean
}) {
  if (cost === null) {
    return <UnconfirmedValue />
  }

  const text = cumulative ? formatNumber(cost) : valueDelta({ baseline: 0, simulated: cost }).text

  if (cost === 0) {
    return <span className="text-fg-muted">{text}원</span>
  }

  return <span className={cost < 0 ? 'text-fg-success' : 'text-fg'}>{text}원</span>
}

function SavingsValue({ savings }: { savings: number | null }) {
  if (savings === null) {
    return <UnconfirmedValue />
  }

  const { text } = valueDelta({ baseline: 0, simulated: savings })

  return `${text}원`
}

function SummarySection({
  spec,
  computed,
  mobile,
  settings,
  naverOptions
}: {
  spec: PackageBlogSpec
  computed: ComputedPackage
  mobile: boolean
  settings: ReactNode
  naverOptions: NaverOptions
}) {
  const { active, naver } = computed
  const recoveryText =
    active.recoveryBps !== null
      ? `회수율 ${formatNumber(active.recoveryBps / 100, { maximumFractionDigits: 1 })}%`
      : '시세 미확인'
  const naverReward = naver ? naver.methods[naverOptions.method].reward : 0
  const listPriceSub =
    naver && naver.surplus > 0
      ? `${formatNumber(spec.priceSera)}세라 × ${spec.purchaseCount}개, 잔여 ${formatNumber(naver.surplus)}세라`
      : `${formatNumber(spec.priceSera)}세라 × ${spec.purchaseCount}개`

  return (
    <>
      <div className="pkg27-status-bar">
        <div className="pkg27-status-meta">
          <StatusChip tone={spec.statusTone}>{spec.statusLabel}</StatusChip>
          {mobile && naver && spec.id === '656' && (
            <TraitBadge badge={{ label: '가상 비교', tone: 'warning' }} />
          )}
          <span>{spec.marketReference}</span>
        </div>
        <span className="pkg27-status-meta">{spec.salePeriod}</span>
      </div>

      {settings}

      <dl className="pkg27-kpi-grid" aria-live="polite">
        <div className="pkg27-kpi-cell">
          <dt className="pkg27-kpi-label">정가 (0%)</dt>
          <dd className="pkg27-kpi-value">{formatWon(computed.listPrice)}</dd>
          <dd className="pkg27-kpi-sub">{listPriceSub}</dd>
        </div>
        <div className="pkg27-kpi-cell">
          <dt className="pkg27-kpi-label">실결제액</dt>
          <dd className="pkg27-kpi-value">{formatWon(computed.payment)}</dd>
          <dd className="pkg27-kpi-sub">
            {computed.saved < 0 ? '추가 비용' : '할인'} {formatWon(Math.abs(computed.saved))} (
            {formatNumber(Math.abs(computed.effectiveDiscount))}%)
          </dd>
          {naverReward > 0 && (
            <dd className="pkg27-kpi-reward">예상 적립 +{formatWon(naverReward)}</dd>
          )}
        </div>
        <div className="pkg27-kpi-cell">
          <dt className="pkg27-kpi-label">순회수 골드</dt>
          <dd className="pkg27-kpi-value">
            {active.netGold !== null ? formatNumber(active.netGold) : <UnconfirmedValue />}
          </dd>
          <dd className="pkg27-kpi-sub">{recoveryText}</dd>
        </div>
        <div className="pkg27-kpi-cell" data-emphasis={active.cost !== null ? 'signal' : undefined}>
          <dt className="pkg27-kpi-label">최저 실질 부담액</dt>
          <dd className="pkg27-kpi-value">
            {active.cost !== null ? formatWon(active.cost) : <UnconfirmedValue />}
          </dd>
          {active.isLowestCost && <dd className="pkg27-kpi-sub">{active.label}</dd>}
        </div>
      </dl>

      <div className="pkg27-milestones" aria-label="주요 회차 보상">
        {spec.milestones.map((milestone) => (
          <div key={milestone.tag} className="pkg27-milestone-card">
            <div className="pkg27-milestone-head">
              <span
                className={
                  milestone.tag === '첫 구매'
                    ? 'badge pkg27-badge-neutral'
                    : 'badge pkg27-badge-signal'
                }
              >
                {milestone.tag}
              </span>
              <span className="pkg27-milestone-meta">{milestone.meta}</span>
            </div>
            <div className="pkg27-milestone-body">
              <ItemWithTooltip item={milestone.item}>
                <span className="pkg27-milestone-name">{milestone.rewardName}</span>
              </ItemWithTooltip>
            </div>
            {(milestone.replacementGold !== null || milestone.replacementPending) && (
              <div className="pkg27-milestone-foot">
                <span className="text-fg-subtle">대체 시세</span>
                {milestone.replacementGold !== null ? (
                  <span className="font-medium text-fg">
                    {formatGold(milestone.replacementGold)}
                  </span>
                ) : (
                  <UnconfirmedValue />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

function RoutesSection({ computed, mobile }: { computed: ComputedPackage; mobile: boolean }) {
  const columns = useMemo(
    () => [
      {
        id: 'route',
        header: <th scope="col">판매 경로</th>,
        cell: (route: ComputedPackage['routes'][number]) => (
          <th scope="row" className="text-left font-normal">
            <div className="pkg27-route-cell">
              <ItemWithTooltip
                item={route.item}
                label={mobile ? route.label : undefined}
                detail={mobile ? `판매 구성 ${route.composition}` : undefined}
              >
                <span className="pkg27-item-name">
                  {mobile && route.iconLabel ? route.iconLabel : route.label}
                </span>
              </ItemWithTooltip>
              {route.isLowestCost && <TraitBadge badge={{ label: '최저 부담', tone: 'success' }} />}
            </div>
          </th>
        )
      },
      {
        id: 'composition',
        header: <th scope="col">판매 구성</th>,
        cell: (route: ComputedPackage['routes'][number]) => (
          <td data-col="composition" className="text-fg-muted">
            {route.composition}
          </td>
        )
      },
      {
        id: 'netGold',
        header: (
          <th scope="col" className="table-num">
            순회수 골드
          </th>
        ),
        cell: (route: ComputedPackage['routes'][number]) => (
          <td className="table-num">
            {route.netGold !== null ? formatNumber(route.netGold) : <UnconfirmedValue />}
          </td>
        )
      },
      {
        id: 'recovery',
        header: (
          <th scope="col" className="table-num">
            회수율
          </th>
        ),
        cell: (route: ComputedPackage['routes'][number]) => (
          <td className="table-num">
            {route.recoveryBps !== null ? (
              `${formatNumber(route.recoveryBps / 100, { maximumFractionDigits: 1 })}%`
            ) : (
              <UnconfirmedValue />
            )}
          </td>
        )
      },
      {
        id: 'cost',
        header: (
          <th scope="col" className="table-num">
            실질 부담액
          </th>
        ),
        cell: (route: ComputedPackage['routes'][number]) => (
          <td className="table-num font-semibold">
            {route.cost !== null ? formatWon(route.cost) : <UnconfirmedValue />}
          </td>
        )
      }
    ],
    [mobile]
  )

  const table = useDataTable({
    data: computed.routes,
    getRowId: (route) => route.value,
    columnVisibility: { composition: !mobile },
    columnOrder: mobile ? ['route', 'cost', 'netGold', 'recovery'] : undefined,
    columns
  })

  return (
    <div className="pkg27-table" data-layout="routes">
      <TableScroll>
        <DataTable table={table} wrap aria-labelledby="routes" />
      </TableScroll>
    </div>
  )
}

function MarketSection({ spec, mobile }: { spec: PackageBlogSpec; mobile: boolean }) {
  const columns = useMemo(
    () => [
      {
        id: 'item',
        header: <th scope="col">구성품</th>,
        cell: (entry: PackageMarketSpec) => (
          <th scope="row" className="text-left font-normal">
            <ItemWithTooltip item={entry.item} label={mobile ? entry.label : undefined}>
              {!mobile && (
                <div className="pkg27-item-stack">
                  <div className="pkg27-item-title-row">
                    <span className="pkg27-item-name">{entry.label}</span>
                    {entry.traits?.map((trait) => (
                      <TraitBadge key={trait.label} badge={trait} />
                    ))}
                  </div>
                  <span className="pkg27-item-detail">{entry.detail}</span>
                </div>
              )}
            </ItemWithTooltip>
          </th>
        )
      },
      {
        id: 'lowest',
        header: (
          <th scope="col" className="table-num">
            최저 등록가
          </th>
        ),
        cell: (entry: PackageMarketSpec) => (
          <td className="table-num">
            {entry.lowest !== null ? goldText(entry.lowest) : <UnconfirmedValue />}
          </td>
        )
      },
      {
        id: 'sold',
        header: (
          <th scope="col" className="table-num">
            최근 거래가
          </th>
        ),
        cell: (entry: PackageMarketSpec) => (
          <td className="table-num">
            {entry.sold !== null ? goldText(Math.round(entry.sold)) : <UnconfirmedValue />}
          </td>
        )
      }
    ],
    [mobile]
  )

  const table = useDataTable({
    data: spec.market,
    getRowId: (entry) => entry.marketId,
    columns
  })

  return (
    <>
      <div className="pkg27-toolbar">
        <span className="text-xs text-fg-subtle">{spec.marketReference}</span>
        <span className="text-xs text-fg-subtle">단위 골드</span>
      </div>
      <div className="pkg27-table" data-layout="market">
        <TableScroll>
          <DataTable table={table} wrap aria-labelledby="market" />
        </TableScroll>
      </div>
    </>
  )
}

type RoundRow =
  | { kind: 'round'; round: ComputedRound }
  | {
      kind: 'repeat'
      label: string
      premiumCoins: number | null
    }

function RoundsSection({
  spec,
  computed,
  mobile
}: {
  spec: PackageBlogSpec
  computed: ComputedPackage
  mobile: boolean
}) {
  const { active } = computed
  const repeatPayment =
    computed.naver ||
    computed.standard?.rows.some(
      (row) => row.discount > 0 && (row.limit === null || row.applied < row.limit)
    )
      ? `정가 ${formatNumber(spec.priceSera)}세라`
      : formatWon(spec.priceSera)
  const totalPremiumCoins = spec.rounds.reduce((sum, round) => sum + (round.premiumCoins ?? 0), 0)

  const rows = useMemo<readonly RoundRow[]>(
    () => [
      ...active.rounds.map((round) => ({ kind: 'round' as const, round })),
      {
        kind: 'repeat' as const,
        label: spec.repeatRound.label,
        premiumCoins: spec.repeatRound.premiumCoins
      }
    ],
    [active.rounds, spec.repeatRound]
  )

  const columns = useMemo(
    () => [
      {
        id: 'purchase',
        header: (
          <th scope="col" className="pkg27-round-number">
            회차
          </th>
        ),
        cell: (row: RoundRow) => (
          <th
            scope="row"
            className="pkg27-round-number text-left font-semibold"
            data-repeat={row.kind === 'repeat' ? 'true' : undefined}
          >
            {row.kind === 'round' ? `${formatNumber(row.round.purchase)}회` : row.label}
          </th>
        )
      },
      {
        id: 'milestone',
        header: (
          <th scope="col" className="pkg27-round-badge">
            <span className="sr-only">보상 구분</span>
          </th>
        ),
        cell: (row: RoundRow) => (
          <td className="pkg27-round-badge">
            {row.kind === 'round' && row.round.milestoneBadge && (
              <TraitBadge badge={row.round.milestoneBadge} />
            )}
          </td>
        )
      },
      {
        id: 'reward',
        header: (
          <th scope="col" data-col="reward">
            지급 보상
          </th>
        ),
        cell: (row: RoundRow) => (
          <td data-col="reward">
            {row.kind === 'round' ? (
              <ItemWithTooltip
                item={row.round.item}
                label={mobile ? row.round.rewardName : undefined}
              >
                {!mobile && <span className="pkg27-item-name">{row.round.rewardName}</span>}
              </ItemWithTooltip>
            ) : (
              <span className="text-fg-muted">반복 지급</span>
            )}
          </td>
        )
      },
      {
        id: 'coin',
        header: (
          <th scope="col" className="table-num">
            프리미엄 코인
          </th>
        ),
        cell: (row: RoundRow) => {
          const coins = row.kind === 'round' ? row.round.premiumCoins : row.premiumCoins

          return (
            <td className="table-num">
              {coins !== null ? (
                <span className="num">{formatNumber(coins)}개</span>
              ) : (
                <span className="text-fg-subtle">{MISSING_VALUE}</span>
              )}
            </td>
          )
        }
      },
      {
        id: 'payment',
        header: (
          <th scope="col" className="table-num">
            {mobile ? '결제액' : '결제액 / 회수 환산액'}
          </th>
        ),
        cell: (row: RoundRow) => (
          <td className="table-num">
            {row.kind === 'round' ? (
              <div className="grid gap-1">
                <span>{formatWon(row.round.payment)}</span>
                {!mobile && (
                  <span className="text-xs text-fg-muted">회수 {recoveredText(row.round)}</span>
                )}
              </div>
            ) : (
              repeatPayment
            )}
          </td>
        )
      },
      {
        id: 'recovered',
        header: (
          <th scope="col" className="table-num">
            회수 환산액
          </th>
        ),
        cell: (row: RoundRow) => (
          <td className="table-num text-fg-muted">
            {row.kind === 'round' ? recoveredText(row.round) : MISSING_VALUE}
          </td>
        )
      },
      {
        id: 'additional',
        header: (
          <th scope="col" className="table-num">
            회차 순부담
          </th>
        ),
        cell: (row: RoundRow) => (
          <td className="table-num">
            {row.kind === 'round' ? (
              <RoundCostValue cost={row.round.additionalCost} />
            ) : (
              <span className="text-fg-subtle">{MISSING_VALUE}</span>
            )}
          </td>
        )
      },
      {
        id: 'cumulative',
        header: (
          <th scope="col" className="table-num">
            누적 순부담
          </th>
        ),
        cell: (row: RoundRow) => (
          <td className="table-num font-semibold">
            {row.kind === 'round' ? (
              <RoundCostValue cost={row.round.cumulativeCost} cumulative />
            ) : (
              <span className="text-fg-subtle">{MISSING_VALUE}</span>
            )}
          </td>
        )
      }
    ],
    [mobile, repeatPayment]
  )

  const table = useDataTable({
    data: rows,
    getRowId: (row) => (row.kind === 'round' ? String(row.round.purchase) : 'repeat'),
    columnVisibility: { recovered: mobile },
    columnPinning: { left: mobile ? ['purchase'] : [] },
    columns
  })

  return (
    <>
      <div className="pkg27-toolbar">
        <span className="num text-xs text-fg-muted">
          <strong className="font-semibold text-fg">
            {active.isLowestCost ? `${active.label} 기준` : '시세 미확인'}
          </strong>
          , 100만 골드당 {formatWon(spec.rate)},{' '}
          <span className="whitespace-nowrap">귀속 보상 가치 제외</span>
        </span>
        <span className="num text-xs text-fg-muted">
          2~10회 프리미엄 코인 합계 {formatNumber(totalPremiumCoins)}개
        </span>
      </div>
      <div className="pkg27-table" data-layout="rounds">
        <TableScroll>
          <DataTable table={table} wrap aria-labelledby="rounds" />
        </TableScroll>
      </div>
    </>
  )
}

function resolveSavingsTone(savingsWon: number | null) {
  if (savingsWon === null || savingsWon === 0) {
    return undefined
  }

  if (savingsWon > 0) {
    return 'success'
  }

  return 'danger'
}

function OwnedSwitch({
  reward,
  owned,
  onToggleOwned
}: {
  reward: PackageRewardSpec
  owned: boolean
  onToggleOwned: (id: string, owned: boolean) => void
}) {
  function handleCheckedChange(checked: boolean) {
    onToggleOwned(reward.id, checked)
  }

  return (
    <label className="pkg27-owned-toggle">
      <Switch
        aria-label={`${reward.label} 이미 보유`}
        checked={owned}
        onCheckedChange={handleCheckedChange}
      />
      {owned ? '이미 보유' : '필요'}
    </label>
  )
}

function RewardsSection({
  spec,
  computed,
  ownedIds,
  onToggleOwned
}: {
  spec: PackageBlogSpec
  computed: ComputedPackage
  ownedIds: ReadonlySet<string>
  onToggleOwned?: (id: string, owned: boolean) => void
}) {
  const { active } = computed
  const savingsTone = resolveSavingsTone(active.savingsWon)

  const columns = useMemo(
    () => [
      {
        id: 'reward',
        header: <th scope="col">주요 보상</th>,
        cell: (reward: PackageRewardSpec) => (
          <th scope="row" className="text-left font-normal">
            <ItemWithTooltip
              item={reward.item}
              label={
                onToggleOwned ? undefined : `${formatNumber(reward.purchase)}회 ${reward.label}`
              }
            >
              <div className="pkg27-item-title-row">
                <span className="badge pkg27-badge-neutral">{formatNumber(reward.purchase)}회</span>
                {onToggleOwned && <span className="pkg27-item-name">{reward.label}</span>}
              </div>
            </ItemWithTooltip>
          </th>
        )
      },
      {
        id: 'gold',
        header: (
          <th scope="col" className="table-num">
            대체 시세
          </th>
        ),
        cell: (reward: PackageRewardSpec) => (
          <td className="table-num">
            {reward.gold !== null ? formatGold(reward.gold) : <UnconfirmedValue />}
          </td>
        )
      },
      {
        id: 'owned',
        header: (
          <th scope="col" className="table-num">
            보유 여부
          </th>
        ),
        cell: (reward: PackageRewardSpec) => {
          const owned = ownedIds.has(reward.id)
          const ownedLabel = owned ? '이미 보유' : '필요'

          return (
            <td className="table-num">
              {onToggleOwned ? (
                <OwnedSwitch reward={reward} owned={owned} onToggleOwned={onToggleOwned} />
              ) : (
                ownedLabel
              )}
            </td>
          )
        }
      }
    ],
    [onToggleOwned, ownedIds]
  )

  const table = useDataTable({
    data: spec.rewards,
    getRowId: (reward) => reward.id,
    columns
  })

  return (
    <>
      <div className="pkg27-table" data-layout="rewards">
        <TableScroll>
          <DataTable table={table} wrap aria-labelledby="rewards" />
        </TableScroll>
      </div>
      <dl className="pkg27-kpi-grid" aria-live="polite">
        <div className="pkg27-kpi-cell">
          <dt className="pkg27-kpi-label">총 대체 가치</dt>
          <dd className="pkg27-kpi-value">
            {active.replacementGold !== null ? (
              goldText(active.replacementGold)
            ) : (
              <UnconfirmedValue />
            )}
          </dd>
          <dd className="pkg27-kpi-sub">필요 보상 기준</dd>
        </div>
        <div className="pkg27-kpi-cell">
          <dt className="pkg27-kpi-label">원화 환산액</dt>
          <dd className="pkg27-kpi-value">
            {active.equivalentWon !== null ? formatWon(active.equivalentWon) : <UnconfirmedValue />}
          </dd>
          <dd className="pkg27-kpi-sub">100만 골드당 {formatWon(spec.rate)}</dd>
        </div>
        <div className="pkg27-kpi-cell">
          <dt className="pkg27-kpi-label">실질 부담액</dt>
          <dd className="pkg27-kpi-value">
            {active.cost !== null ? formatWon(active.cost) : <UnconfirmedValue />}
          </dd>
          {active.isLowestCost && <dd className="pkg27-kpi-sub">{active.label}</dd>}
        </div>
        <div className="pkg27-kpi-cell" data-emphasis={savingsTone}>
          <dt className="pkg27-kpi-label">실사용 절약액</dt>
          <dd className="pkg27-kpi-value">
            <SavingsValue savings={active.savingsWon} />
          </dd>
          <dd className="pkg27-kpi-sub">환산액 − 실질 부담액</dd>
        </div>
      </dl>
    </>
  )
}

function BasisValue({ entry }: { entry: PackageBlogSpec['basis'][number] }) {
  if (entry.links) {
    return (
      <>
        {entry.links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="pkg27-source-link focus-ring"
          >
            {link.label}
            <ExternalLinkIcon className="size-icon-sm" aria-hidden="true" />
          </a>
        ))}
      </>
    )
  }

  if (entry.statusTone) {
    return <StatusChip tone={entry.statusTone}>{entry.value}</StatusChip>
  }

  return <>{entry.value}</>
}

function buildBasisEntries(
  spec: PackageBlogSpec,
  naverOptions: NaverOptions,
  computed: ComputedPackage
): PackageBlogSpec['basis'] {
  const basis = [
    ...spec.basis,
    { label: '골드 환산', value: `100만 골드당 ${formatWon(spec.rate)}` }
  ]

  if (computed.standard) {
    const conditions = computed.standard.rows.map((row) => {
      const rate = formatNumber(row.discount, { maximumFractionDigits: 2 })
      const limit = row.limit !== null ? `한도 ${formatWon(row.limit)}` : '한도 미적용'

      return `${row.label} ${rate}% (${limit})`
    })

    return [...basis, { label: '충전 할인', value: conditions.join(', ') }]
  }

  const naverEntries: PackageBlogSpec['basis'] = [
    {
      label: '세라 전환 쿠폰',
      value: '2027년 1월'
    },
    {
      label: '쿠폰 적용',
      value: '행사 기준 1인당 각 1장, ID별 보유분만 전환 건당 1장씩 사용'
    },
    {
      label: '전환 조건',
      value: `네이버 게임캐쉬 → 세라, 1회 최대 100,000원, 1,000세라 단위 가정, ID ${naverOptions.count}개`
    },
    {
      label: '회차 결제',
      value: '시작 잔액 0세라, 구매 수량별 최소 결제액의 차이'
    },
    {
      label: '선물 단위',
      value: '세라상품권 50,000 / 30,000 / 10,000 / 5,000원권 (네이버 채널링 간)'
    },
    {
      label: '게임캐쉬 충전',
      value: '동일 명의 ID 합산 한도'
    },
    {
      label: '직접 결제 한도',
      value: '컬쳐랜드, 해피머니 합산 월 100,000원 (일시 중지 공지)'
    },
    {
      label: 'Npay 전환',
      value: '컬쳐캐쉬 기준, 지류 ㈜문화상품권 직접 전환 종료'
    }
  ]

  return [
    ...basis,
    ...naverEntries,
    {
      label: '네이버 채널링 출처',
      value: '네이버 채널링 공지 및 도움말',
      links: NAVER_SOURCE_LINKS
    }
  ]
}

function BasisSection({
  spec,
  naverOptions,
  computed
}: {
  spec: PackageBlogSpec
  naverOptions: NaverOptions
  computed: ComputedPackage
}) {
  const entries = buildBasisEntries(spec, naverOptions, computed)

  return (
    <dl className="pkg27-basis">
      {entries.map((entry) => {
        const fullSpan =
          entry.links !== undefined ||
          entry.label === '코인 교환' ||
          entry.label === '시세 기준' ||
          entry.label === '충전 할인' ||
          entry.label === '전환 조건' ||
          entry.label === '직접 결제 한도'

        return (
          <div
            key={entry.label}
            className="pkg27-basis-row"
            data-span={fullSpan ? 'full' : undefined}
          >
            <dt className="pkg27-basis-label">{entry.label}</dt>
            <dd className="pkg27-basis-value">
              <BasisValue entry={entry} />
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

function GoldRateField({ rate, onChange }: { rate: number; onChange: (next: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && (draft === '' || Number(draft) !== rate)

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
    <div className="pkg27-route-bar">
      <span className="pkg27-route-label">골드 환산</span>
      <div className="pkg27-gold-rate">
        <span>100만 골드 =</span>
        <TextField size="sm" invalid={invalid}>
          <TextFieldNumericInput
            aria-label="100만 골드당 원화 (원)"
            value={draft ?? rate}
            min={1}
            max={99_999}
            step={1}
            onValueChange={handleChange}
            onBlur={handleBlur}
          />
        </TextField>
        <span>원</span>
      </div>
    </div>
  )
}

export function PackageCalculator({
  initialSpec,
  children
}: {
  initialSpec: PackageBlogSpec
  children: (sections: BlogPost['sections']) => ReactNode
}) {
  const [rate, setRate] = useState(initialSpec.rate)
  const spec = useMemo(() => ({ ...initialSpec, rate }), [initialSpec, rate])
  const [mobile, setMobile] = useState(false)
  useLayoutEffect(() => {
    const viewport = window.matchMedia('(width < 768px)')
    function resize() {
      setMobile(viewport.matches)
    }
    resize()
    viewport.addEventListener('change', resize)

    return () => viewport.removeEventListener('change', resize)
  }, [])

  const [accountMode, setAccountMode] = useState<AccountMode>('standard')
  const [tiers, setTiers] = useState<readonly ChargeTierSpec[]>(spec.tiers)
  const [naverOptions, setNaverOptions] = useState<NaverOptions>(() => defaultNaverOptions)
  const [ownedIds, setOwnedIds] = useState<ReadonlySet<string>>(() => new Set())
  const isNaver = accountMode === 'naver'

  const computed = useMemo(
    () => computePackage(spec, ownedIds, isNaver ? naverOptions : undefined, tiers),
    [isNaver, naverOptions, ownedIds, spec, tiers]
  )

  function handleToggleOwned(id: string, owned: boolean) {
    setOwnedIds((previous) => {
      const next = new Set(previous)

      if (owned) {
        next.add(id)
      } else {
        next.delete(id)
      }

      return next
    })
  }

  function resetTiers() {
    setTiers(spec.tiers)
  }

  const standardEditor = computed.standard && (
    <StandardChargeEditor plan={computed.standard} onChange={setTiers} onReset={resetTiers} />
  )
  const purchase = (
    <div className="pkg27-control-stack">
      <div className="pkg27-route-bar">
        <div className="pkg27-item-title-row">
          <span className="pkg27-route-label">계정 유형</span>
          {accountMode === 'naver' && (
            <TraitBadge badge={{ label: '넥슨 ID 네이버 간편 로그인 제외', tone: 'neutral' }} />
          )}
          {accountMode === 'naver' && spec.id === '656' && (
            <TraitBadge badge={{ label: '가상 비교', tone: 'warning' }} />
          )}
        </div>
        <ChipGroup
          items={ACCOUNT_MODE_ITEMS}
          value={accountMode}
          aria-label="계정 유형"
          onValueChange={setAccountMode}
        />
      </div>

      {isNaver && <NaverAccountCount options={naverOptions} onChange={setNaverOptions} />}
      <GoldRateField rate={rate} onChange={setRate} />
    </div>
  )
  const accountLabel = isNaver ? `네이버 채널링 ID ${naverOptions.count}개` : '일반 계정'
  const tabSettings = {
    payment: computed.payment,
    accountLabel,
    purchase,
    coupons: computed.naver && <NaverCoupons options={naverOptions} onChange={setNaverOptions} />,
    paymentOptions: computed.naver ? (
      <NaverPaymentOptions
        options={naverOptions}
        plan={computed.naver}
        onChange={setNaverOptions}
      />
    ) : (
      standardEditor
    ),
    rewards: spec.rewards.map((reward) => (
      <div key={reward.id} className="flex items-center justify-between gap-3 text-sm">
        <ItemWithTooltip item={reward.item}>
          <span className="pkg27-item-name">{reward.label}</span>
        </ItemWithTooltip>
        <OwnedSwitch
          reward={reward}
          owned={ownedIds.has(reward.id)}
          onToggleOwned={handleToggleOwned}
        />
      </div>
    ))
  }
  const naverPanel = computed.naver && (
    <NaverChargePanel
      mobile={mobile}
      options={naverOptions}
      plan={computed.naver}
      onChange={setNaverOptions}
    />
  )
  const settings = mobile ? (
    naverPanel
  ) : (
    <DesktopSettings
      bar={
        <DesktopSettingsBar
          {...tabSettings}
          routeLabel={computed.active.isLowestCost ? computed.active.label : '시세 미확인'}
          rate={rate}
        />
      }
    >
      <SettingsAccordion
        title="구매 조건"
        summary={
          <>
            <span className="badge pkg27-badge-neutral">{accountLabel}</span>
            <span className="badge pkg27-badge-neutral num">100만 골드당 {formatWon(rate)}</span>
          </>
        }
      >
        <div className="pkg27-std-body">{purchase}</div>
      </SettingsAccordion>
      {computed.standard && (
        <StandardChargePanel plan={computed.standard}>{standardEditor}</StandardChargePanel>
      )}
      {naverPanel}
    </DesktopSettings>
  )
  const sections: BlogPost['sections'] = [
    {
      id: 'summary',
      title: PACKAGE_SECTIONS.summary,
      body: (
        <SummarySection
          spec={spec}
          computed={computed}
          mobile={mobile}
          settings={settings}
          naverOptions={naverOptions}
        />
      )
    },
    {
      id: 'routes',
      title: PACKAGE_SECTIONS.routes,
      body: <RoutesSection computed={computed} mobile={mobile} />
    },
    {
      id: 'market',
      title: PACKAGE_SECTIONS.market,
      body: <MarketSection spec={spec} mobile={mobile} />
    },
    {
      id: 'rounds',
      title: PACKAGE_SECTIONS.rounds,
      body: <RoundsSection spec={spec} computed={computed} mobile={mobile} />
    },
    {
      id: 'rewards',
      title: PACKAGE_SECTIONS.rewards,
      body: (
        <RewardsSection
          spec={spec}
          computed={computed}
          ownedIds={ownedIds}
          onToggleOwned={mobile ? undefined : handleToggleOwned}
        />
      )
    },
    {
      id: 'basis',
      title: PACKAGE_SECTIONS.basis,
      body: <BasisSection spec={spec} naverOptions={naverOptions} computed={computed} />
    }
  ]

  return (
    <div className="pkg27-shell">
      {children(sections)}
      {mobile && <MobilePackageSettings {...tabSettings} />}
    </div>
  )
}
