import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  ChipGroup,
  DataTable,
  StatusChip,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { LineChart } from '#shared/ui/chart/LineChart'
import {
  buildHistoryAxis,
  buildItemMarketMetrics,
  buildRouteRecoveryMetrics,
  MARKET_PERIOD_ITEMS,
  type MarketHistoryPeriod,
  type PriceDelta,
  type PriceRange,
  ROUTE_SUMMARY_KEY
} from './market-history'
import type { PackageBlogSpec, PackageMarketSpec } from './package-types'
import './package-market-chart.css'

type MarketViewMode = 'manual' | 'market'

const SPARKLINE_WIDTH = 64
const SPARKLINE_HEIGHT = 22
const SPARKLINE_PAD = 2
const OPEN_DELAY_MS = 120
const CLOSE_DELAY_MS = 240
const SALE_PRICE_LABEL = '판매 희망가 (골드)'

const MOBILE_SHORT_LABELS: Readonly<Record<string, string>> = {
  'awakening-bundle': '패키지',
  'awakening-avatar': '아바타 상자',
  'awakening-title': '칭호 상자',
  'awakening-aura': '오라 상자',
  'awakening-creature': '크리쳐 상자',
  'awakening-sera': '세라 상자',
  'awakening-amplify-box': '증폭권 상자'
}

function compactGoldTick(value: number): string {
  if (value >= 100_000_000) {
    const eok = value / 100_000_000

    return `${formatNumber(eok, { maximumFractionDigits: 2 })}억`
  }

  if (value >= 10_000) {
    const man = Math.round(value / 10_000)

    return `${formatNumber(man)}만`
  }

  return formatNumber(value)
}

function formatTableGold(value: number, mobile: boolean): string {
  if (mobile) {
    return compactGoldTick(Math.round(value))
  }

  return goldText(Math.round(value))
}

function itemLabelOf(entry: PackageMarketSpec, mobile: boolean): string {
  if (mobile) {
    const shortLabel = MOBILE_SHORT_LABELS[entry.marketId]

    if (shortLabel) {
      return shortLabel
    }
  }

  return entry.label
}

type ComparisonRow =
  | {
      readonly kind: 'item'
      readonly key: string
      readonly entry: PackageMarketSpec
      readonly current: number | null
      readonly listingObserved: boolean
      readonly sold: number | null
      readonly delta24h: PriceDelta | null
      readonly delta7d: PriceDelta | null
      readonly sparkline: readonly (number | null)[]
      readonly range: PriceRange | null
    }
  | {
      readonly kind: 'route'
      readonly key: string
      readonly current: number | null
      readonly listingObserved: false
      readonly sold: null
      readonly delta24h: PriceDelta | null
      readonly delta7d: PriceDelta | null
      readonly sparkline: readonly (number | null)[]
      readonly range: PriceRange | null
    }

function formatSignedGold(diff: number): string {
  const rounded = Math.round(Math.abs(diff))
  const sign = diff > 0 ? '+' : '-'

  return `${sign}${goldText(rounded)}`
}

function DeltaText({ delta, showDiff = false }: { delta: PriceDelta | null; showDiff?: boolean }) {
  if (delta === null) {
    return <span className="pkg27-delta-flat num">{MISSING_VALUE}</span>
  }

  const rounded = Math.round(delta.pct * 10) / 10

  if (rounded === 0) {
    return <span className="pkg27-delta-flat num">0.0%</span>
  }

  const isUp = rounded > 0
  const arrow = isUp ? '▲' : '▼'
  const toneClass = isUp ? 'pkg27-delta-up' : 'pkg27-delta-down'
  const pctText = `${arrow} ${formatNumber(Math.abs(rounded), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })}%`

  if (showDiff) {
    return (
      <span className={`${toneClass} num`}>
        {pctText} ({formatSignedGold(delta.diff)})
      </span>
    )
  }

  return <span className={`${toneClass} num`}>{pctText}</span>
}

function sparklineStroke(first: number, last: number): string {
  if (last > first) {
    return 'var(--color-chart-8)'
  }

  if (last < first) {
    return 'var(--color-chart-1)'
  }

  return 'var(--color-fg-subtle)'
}

function formatHeaderValue(
  isRouteSelected: boolean,
  bestNetGold: number | null,
  currentListing: number | null,
  listingObserved: boolean
): string {
  if (isRouteSelected) {
    if (bestNetGold !== null) {
      return goldText(Math.round(bestNetGold))
    }

    return '미확인'
  }

  if (currentListing !== null) {
    return goldText(Math.round(currentListing))
  }

  if (listingObserved) {
    return '매물 없음'
  }

  return '미확인'
}

function Sparkline({ values }: { values: readonly (number | null)[] }) {
  const finite = values.filter((value): value is number => value !== null)

  if (finite.length < 2) {
    return <span className="pkg27-delta-flat">{MISSING_VALUE}</span>
  }

  const min = Math.min(...finite)
  const max = Math.max(...finite)
  const span = max - min
  const innerWidth = SPARKLINE_WIDTH - SPARKLINE_PAD * 2
  const innerHeight = SPARKLINE_HEIGHT - SPARKLINE_PAD * 2

  const segments: string[] = []
  let current: string[] = []

  for (let index = 0; index < values.length; index++) {
    const value = values[index]

    if (value === null) {
      if (current.length > 0) {
        segments.push(current.join(' '))
        current = []
      }

      continue
    }

    const x =
      SPARKLINE_PAD +
      (values.length > 1 ? (index / (values.length - 1)) * innerWidth : innerWidth / 2)
    const ratio = span > 0 ? (value - min) / span : 0.5
    const y = SPARKLINE_PAD + (1 - ratio) * innerHeight
    current.push(`${current.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
  }

  if (current.length > 0) {
    segments.push(current.join(' '))
  }

  const first = finite[0]
  const last = finite[finite.length - 1]
  const stroke = sparklineStroke(first, last)

  return (
    <svg
      className="pkg27-sparkline"
      viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
      aria-hidden="true"
    >
      {segments.map((path, index) => (
        <path
          key={index}
          d={path}
          fill="none"
          stroke={stroke}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}

function RangeBar({ range }: { range: PriceRange | null }) {
  if (range === null) {
    return <span className="pkg27-delta-flat">{MISSING_VALUE}</span>
  }

  const leftPct = range.currentRatio !== null ? `${(range.currentRatio * 100).toFixed(1)}%` : null

  return (
    <div className="pkg27-range-cell">
      <div className="pkg27-range-track" aria-hidden="true">
        {leftPct !== null && <span className="pkg27-range-marker" style={{ left: leftPct }} />}
      </div>
      <div className="pkg27-range-labels num">
        <span>{goldText(Math.round(range.min))}</span>
        <span>{goldText(Math.round(range.max))}</span>
      </div>
    </div>
  )
}

function formatAxisGold(value: number) {
  return goldText(Math.round(value))
}

function formatTooltipGold(value: number) {
  return `${formatNumber(Math.round(value))} 골드`
}

type DetailPanelProps = Readonly<{
  spec: PackageBlogSpec
  selectedKey: string
  period: MarketHistoryPeriod
  onPeriodChange: (period: MarketHistoryPeriod) => void
  selectedItem: PackageMarketSpec | undefined
  itemMetrics: ReturnType<typeof buildItemMarketMetrics> | null
  routeMetrics: ReturnType<typeof buildRouteRecoveryMetrics>
  chartHeight?: number
}>

function MarketChartBody({
  spec,
  selectedKey,
  period,
  onPeriodChange,
  selectedItem,
  itemMetrics,
  routeMetrics,
  chartHeight = 210
}: DetailPanelProps) {
  const isRoute = selectedKey === ROUTE_SUMMARY_KEY
  const scheduledAt = spec.history?.scheduledAt ?? []
  const { x, timeAxis } = useMemo(
    () => buildHistoryAxis(scheduledAt, period),
    [scheduledAt, period]
  )
  const series = isRoute ? routeMetrics.series : (itemMetrics?.series ?? [])
  const hasAnyPoint = series.some((line) => line.values.some((value) => value !== null))
  const range = isRoute ? routeMetrics.range : (itemMetrics?.range ?? null)
  const chartLabel = isRoute
    ? '10개 순회수 골드 3경로 비교 차트'
    : `${selectedItem?.label ?? '구성품'} 시세 추이 차트`

  return (
    <>
      <div className="pkg27-market-period-bar">
        <ChipGroup
          items={MARKET_PERIOD_ITEMS}
          value={period}
          aria-label="시세 조회 기간"
          onValueChange={onPeriodChange}
        />
        <span className="text-xs text-fg-subtle">{spec.marketReference}</span>
      </div>

      {x.length > 0 && timeAxis && hasAnyPoint ? (
        <LineChart
          key={selectedKey}
          label={chartLabel}
          x={x}
          timeAxis={timeAxis}
          series={series}
          formatTick={formatAxisGold}
          formatValue={formatTooltipGold}
          height={chartHeight}
          fitValues
        />
      ) : (
        <div className="pkg27-market-empty">수집된 시세 이력이 없습니다</div>
      )}

      <dl className="pkg27-market-facts">
        {isRoute ? (
          <div className="pkg27-market-fact">
            <dt>최고 회수 경로</dt>
            <dd>{routeMetrics.bestLabel ?? MISSING_VALUE}</dd>
          </div>
        ) : (
          <div className="pkg27-market-fact">
            <dt>최근 거래가 대비</dt>
            <dd>
              <DeltaText delta={itemMetrics?.vsSales ?? null} showDiff />
            </dd>
          </div>
        )}
        <div className="pkg27-market-fact">
          <dt>기간 최저</dt>
          <dd className="num">{range ? goldText(Math.round(range.min)) : MISSING_VALUE}</dd>
        </div>
        <div className="pkg27-market-fact">
          <dt>기간 최고</dt>
          <dd className="num">{range ? goldText(Math.round(range.max)) : MISSING_VALUE}</dd>
        </div>
      </dl>
    </>
  )
}

export type PackageMarketSectionProps = Readonly<{
  spec: PackageBlogSpec
  mobile: boolean
  manualCount: number
  renderSalePriceField: (entry: PackageMarketSpec, onFocus: () => void) => ReactNode
}>

export function PackageMarketSection({
  spec,
  mobile,
  manualCount,
  renderSalePriceField
}: PackageMarketSectionProps) {
  const ended = spec.statusLabel === '판매 종료'
  const [mode, setMode] = useState<MarketViewMode>(() => (ended ? 'market' : 'manual'))
  const effectiveMode: MarketViewMode = ended ? 'market' : mode
  const [period, setPeriod] = useState<MarketHistoryPeriod>('7d')
  const [selectedKey, setSelectedKey] = useState<string>(
    () => spec.market[0]?.marketId ?? ROUTE_SUMMARY_KEY
  )
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [pinnedKey, setPinnedKey] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const dockOpenRef = useRef(false)

  const activeDockKey = mobile ? null : (pinnedKey ?? hoveredKey)

  useEffect(() => {
    dockOpenRef.current = activeDockKey !== null
  }, [activeDockKey])

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  useEffect(() => () => clearTimers(), [clearTimers])

  useEffect(() => {
    if (!mobile) {
      return
    }

    clearTimers()
  }, [mobile, clearTimers])

  useEffect(() => {
    if (activeDockKey === null) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        clearTimers()
        setPinnedKey(null)
        setHoveredKey(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeDockKey, clearTimers])

  const modeItems = useMemo<{ value: MarketViewMode; label: string }[]>(
    () => [
      { value: 'manual', label: manualCount > 0 ? `판매 희망가 (${manualCount})` : '판매 희망가' },
      { value: 'market', label: '시세 보기' }
    ],
    [manualCount]
  )

  const itemMetricsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildItemMarketMetrics>>()

    for (const entry of spec.market) {
      const listingObserved = entry.lowestObserved ?? entry.lowest !== null
      const salesObserved = entry.soldObserved ?? entry.sold !== null

      map.set(
        entry.marketId,
        buildItemMarketMetrics(
          spec.history,
          entry.marketId,
          { value: entry.lowest, observed: listingObserved, checkedAt: entry.lowestCheckedAt },
          { value: entry.sold, observed: salesObserved, checkedAt: entry.soldCheckedAt },
          period
        )
      )
    }

    return map
  }, [spec.history, spec.market, period])

  const routeMetrics = useMemo(
    () => buildRouteRecoveryMetrics(spec, spec.history, period),
    [spec, period]
  )

  const effectiveKey = mobile ? selectedKey : (activeDockKey ?? selectedKey)
  const selectedItem = spec.market.find((entry) => entry.marketId === effectiveKey)
  const selectedItemMetrics =
    effectiveKey === ROUTE_SUMMARY_KEY ? null : (itemMetricsMap.get(effectiveKey) ?? null)

  const isRouteSelected = effectiveKey === ROUTE_SUMMARY_KEY
  const headerTitle = isRouteSelected ? '10개 순회수 골드' : (selectedItem?.label ?? '')
  const headerValue = formatHeaderValue(
    isRouteSelected,
    routeMetrics.bestNetGold,
    selectedItemMetrics?.currentListing ?? null,
    selectedItemMetrics?.listingObserved ?? false
  )
  const headerDelta = isRouteSelected
    ? routeMetrics.delta1h
    : (selectedItemMetrics?.delta1h ?? null)

  const handleRowHoverEnter = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (mobile) {
        return
      }

      const key = event.currentTarget.dataset.rowKey

      if (!key) {
        return
      }

      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }

      if (pinnedKey !== null) {
        return
      }

      if (dockOpenRef.current) {
        setHoveredKey(key)
        setSelectedKey(key)

        return
      }

      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current)
      }

      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null
        setHoveredKey(key)
        setSelectedKey(key)
      }, OPEN_DELAY_MS)
    },
    [mobile, pinnedKey]
  )

  const handleRowHoverLeave = useCallback(() => {
    if (mobile) {
      return
    }

    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }

    if (pinnedKey !== null) {
      return
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      setHoveredKey(null)
    }, CLOSE_DELAY_MS)
  }, [mobile, pinnedKey])

  const handleDockMouseEnter = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const handleDockClose = useCallback(() => {
    clearTimers()
    setPinnedKey(null)
    setHoveredKey(null)
  }, [clearTimers])

  const handleManualFocus = useCallback(() => {
    if (pinnedKey === null) {
      clearTimers()
      setHoveredKey(null)
    }
  }, [clearTimers, pinnedKey])

  const handleSelectRow = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const key = event.currentTarget.dataset.rowKey

      if (!key) {
        return
      }

      setSelectedKey(key)

      if (mobile) {
        clearTimers()
        setPinnedKey(null)
        setHoveredKey(null)
        setSheetOpen(true)

        return
      }

      clearTimers()
      setPinnedKey((current) => (current === key ? null : key))
      setHoveredKey(key)
    },
    [clearTimers, mobile]
  )

  const rows = useMemo<readonly ComparisonRow[]>(() => {
    const itemRows: ComparisonRow[] = spec.market.map((entry) => {
      const metrics = itemMetricsMap.get(entry.marketId)
      const current = metrics ? metrics.currentListing : entry.lowest
      const listingObserved = metrics
        ? metrics.listingObserved
        : (entry.lowestObserved ?? entry.lowest !== null)
      const sold = metrics ? metrics.currentSales : entry.sold
      const delta24h = metrics?.delta24h ?? null
      const delta7d = metrics?.delta7d ?? null
      const sparkline = metrics?.sparkline ?? []
      const range = metrics?.range ?? null

      return {
        kind: 'item',
        key: entry.marketId,
        entry,
        current,
        listingObserved,
        sold,
        delta24h,
        delta7d,
        sparkline,
        range
      }
    })

    if (effectiveMode === 'manual') {
      return itemRows
    }

    return [
      ...itemRows,
      {
        kind: 'route',
        key: ROUTE_SUMMARY_KEY,
        current: routeMetrics.bestNetGold,
        listingObserved: false,
        sold: null,
        delta24h: routeMetrics.delta24h,
        delta7d: routeMetrics.delta7d,
        sparkline: routeMetrics.sparkline,
        range: routeMetrics.range
      }
    ]
  }, [spec.market, itemMetricsMap, effectiveMode, routeMetrics])

  const columns = useMemo(
    () => [
      {
        id: 'item',
        header: <th scope="col">구성품</th>,
        cell: (row: ComparisonRow) => {
          const pressed = effectiveKey === row.key && activeDockKey !== null

          if (row.kind === 'route') {
            return (
              <th scope="row" className="text-left font-semibold">
                <button
                  type="button"
                  className="pkg27-market-row-btn focus-ring-inset"
                  data-row-key={row.key}
                  aria-pressed={pressed}
                  onClick={handleSelectRow}
                  onMouseEnter={handleRowHoverEnter}
                  onMouseLeave={handleRowHoverLeave}
                >
                  <span className="pkg27-item-name">
                    {mobile ? '10개 순회수' : '10개 순회수 골드'}
                  </span>
                </button>
              </th>
            )
          }

          return (
            <th scope="row" className="text-left font-normal">
              <button
                type="button"
                className="pkg27-market-row-btn focus-ring-inset"
                data-row-key={row.key}
                aria-pressed={pressed}
                onClick={handleSelectRow}
                onMouseEnter={handleRowHoverEnter}
                onMouseLeave={handleRowHoverLeave}
              >
                {row.entry.item.iconUrl && (
                  <ItemIcon
                    itemId={null}
                    src={row.entry.item.iconUrl}
                    size="sm"
                    rarity={itemRarityOfGrade(row.entry.item.rarity ?? null)}
                  />
                )}
                <span className="pkg27-item-name">{itemLabelOf(row.entry, mobile)}</span>
              </button>
            </th>
          )
        }
      },
      {
        id: 'lowest',
        header: (
          <th scope="col" className="table-num">
            최저 등록가
          </th>
        ),
        cell: (row: ComparisonRow) => (
          <td className="table-num num">
            {row.current !== null ? (
              formatTableGold(row.current, mobile)
            ) : (
              <span className="pkg27-unconfirmed">
                {row.kind === 'item' && row.listingObserved ? '매물 없음' : '미확인'}
              </span>
            )}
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
        cell: (row: ComparisonRow) => (
          <td className="table-num num">
            {row.sold !== null ? (
              formatTableGold(row.sold, mobile)
            ) : (
              <span className="pkg27-unconfirmed">미확인</span>
            )}
          </td>
        )
      },
      {
        id: 'salePrice',
        header: (
          <th scope="col" className="table-num">
            {SALE_PRICE_LABEL}
          </th>
        ),
        cell: (row: ComparisonRow) => (
          <td className="pkg27-sale-price">
            {row.kind === 'item'
              ? renderSalePriceField(row.entry, handleManualFocus)
              : MISSING_VALUE}
          </td>
        )
      },
      {
        id: 'delta24h',
        header: (
          <th scope="col" className="table-num">
            24시간
          </th>
        ),
        cell: (row: ComparisonRow) => (
          <td className="table-num">
            <DeltaText delta={row.delta24h} />
          </td>
        )
      },
      {
        id: 'delta7d',
        header: (
          <th scope="col" className="table-num">
            7일
          </th>
        ),
        cell: (row: ComparisonRow) => (
          <td className="table-num">
            <DeltaText delta={row.delta7d} />
          </td>
        )
      },
      {
        id: 'sparkline',
        header: <th scope="col">흐름</th>,
        cell: (row: ComparisonRow) => (
          <td>
            <Sparkline values={row.sparkline} />
          </td>
        )
      },
      {
        id: 'range',
        header: <th scope="col">기간 최저 ~ 최고</th>,
        cell: (row: ComparisonRow) => (
          <td>
            <RangeBar range={row.range} />
          </td>
        )
      }
    ],
    [
      activeDockKey,
      effectiveKey,
      handleManualFocus,
      handleRowHoverEnter,
      handleRowHoverLeave,
      handleSelectRow,
      mobile,
      renderSalePriceField
    ]
  )

  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.key,
    columnVisibility: {
      sold: effectiveMode === 'manual',
      salePrice: effectiveMode === 'manual',
      delta24h: effectiveMode === 'market',
      delta7d: effectiveMode === 'market' && !mobile,
      sparkline: effectiveMode === 'market',
      range: effectiveMode === 'market' && !mobile
    },
    columns
  })

  return (
    <>
      <div className="pkg27-market-toolbar">
        <div className="pkg27-market-toolbar-meta">
          <span className="text-xs text-fg-subtle">{spec.marketReference}</span>
          <span className="text-xs text-fg-subtle">단위 골드</span>
          {ended && <StatusChip tone="neutral">보관 시세</StatusChip>}
        </div>
        {!ended && (
          <ChipGroup
            items={modeItems}
            value={effectiveMode}
            aria-label="시세 표시 모드"
            onValueChange={setMode}
          />
        )}
      </div>

      <div className="pkg27-table pkg27-market-table" data-layout="market">
        <TableScroll>
          <DataTable table={table} wrap aria-labelledby="market" />
        </TableScroll>
      </div>

      {!mobile && activeDockKey !== null && (
        <aside
          className="pkg27-market-fixed-dock"
          aria-label="구성품 시세 차트"
          onMouseEnter={handleDockMouseEnter}
          onMouseLeave={handleRowHoverLeave}
        >
          <div className="pkg27-market-dock-head">
            <div className="pkg27-market-card-title">
              {selectedItem?.item.iconUrl && (
                <ItemIcon
                  itemId={null}
                  src={selectedItem.item.iconUrl}
                  size="md"
                  rarity={itemRarityOfGrade(selectedItem.item.rarity ?? null)}
                />
              )}
              <div className="pkg27-market-dock-title-stack">
                <strong className="text-sm font-semibold text-fg">{headerTitle}</strong>
                <div className="pkg27-market-card-price">
                  <span className="pkg27-market-card-value num">{headerValue}</span>
                  <DeltaText delta={headerDelta} showDiff />
                </div>
              </div>
            </div>
            <div className="pkg27-market-dock-actions">
              {pinnedKey !== null && <StatusChip tone="signal">고정됨</StatusChip>}
              <button
                type="button"
                className="pkg27-market-dock-close focus-ring-inset"
                aria-label="차트 닫기"
                onClick={handleDockClose}
              >
                닫기
              </button>
            </div>
          </div>

          <div className="pkg27-market-chart-body">
            <MarketChartBody
              spec={spec}
              selectedKey={effectiveKey}
              period={period}
              onPeriodChange={setPeriod}
              selectedItem={selectedItem}
              itemMetrics={selectedItemMetrics}
              routeMetrics={routeMetrics}
            />
          </div>
        </aside>
      )}

      {mobile && (
        <BottomSheet
          title={headerTitle || '시세 상세'}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
        >
          <div className="pkg27-mobile-sheet-body">
            <div className="pkg27-market-card-price">
              <span className="pkg27-market-card-value num">{headerValue}</span>
              <DeltaText delta={headerDelta} showDiff />
            </div>
            <MarketChartBody
              spec={spec}
              selectedKey={selectedKey}
              period={period}
              onPeriodChange={setPeriod}
              selectedItem={selectedItem}
              itemMetrics={selectedItemMetrics}
              routeMetrics={routeMetrics}
              chartHeight={200}
            />
          </div>
        </BottomSheet>
      )}
    </>
  )
}
