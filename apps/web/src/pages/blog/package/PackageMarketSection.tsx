import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  ChipGroup,
  Collapsible,
  DataTable,
  MotionChevron,
  StatusChip,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { type ReactNode, useCallback, useMemo, useState } from 'react'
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

type MarketViewMode = 'market' | 'manual'

const SPARKLINE_WIDTH = 64
const SPARKLINE_HEIGHT = 22
const SPARKLINE_PAD = 2

type ComparisonRow =
  | {
      readonly kind: 'item'
      readonly key: string
      readonly entry: PackageMarketSpec
      readonly current: number | null
      readonly delta24h: PriceDelta | null
      readonly delta7d: PriceDelta | null
      readonly sparkline: readonly (number | null)[]
      readonly range: PriceRange | null
    }
  | {
      readonly kind: 'route'
      readonly key: string
      readonly current: number | null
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
  currentListing: number | null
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

  return '매물 없음'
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
  chartHeight = 220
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
        <span className="text-xs text-fg-subtle">단위 골드</span>
      </div>

      {x.length > 0 && timeAxis && hasAnyPoint ? (
        <LineChart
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
  manualTable: ReactNode
}>

export function PackageMarketSection({
  spec,
  mobile,
  manualCount,
  manualTable
}: PackageMarketSectionProps) {
  const [mode, setMode] = useState<MarketViewMode>('market')
  const [period, setPeriod] = useState<MarketHistoryPeriod>('7d')
  const [chartOpen, setChartOpen] = useState(true)
  const [selectedKey, setSelectedKey] = useState<string>(
    () => spec.market[0]?.marketId ?? ROUTE_SUMMARY_KEY
  )
  const [sheetOpen, setSheetOpen] = useState(false)

  const ended = spec.statusLabel === '판매 종료'

  const modeItems = useMemo<{ value: MarketViewMode; label: string }[]>(
    () => [
      { value: 'market', label: '시세 보기' },
      { value: 'manual', label: manualCount > 0 ? `판매 희망가 (${manualCount})` : '판매 희망가' }
    ],
    [manualCount]
  )

  const itemMetricsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildItemMarketMetrics>>()

    for (const entry of spec.market) {
      map.set(
        entry.marketId,
        buildItemMarketMetrics(spec.history, entry.marketId, entry.lowest, entry.sold, period)
      )
    }

    return map
  }, [spec.history, spec.market, period])

  const routeMetrics = useMemo(
    () => buildRouteRecoveryMetrics(spec, spec.history, period),
    [spec, period]
  )

  const selectedItem = spec.market.find((entry) => entry.marketId === selectedKey)
  const selectedItemMetrics =
    selectedKey === ROUTE_SUMMARY_KEY ? null : (itemMetricsMap.get(selectedKey) ?? null)

  const isRouteSelected = selectedKey === ROUTE_SUMMARY_KEY
  const headerTitle = isRouteSelected ? '10개 순회수 골드' : (selectedItem?.label ?? '')
  const headerValue = formatHeaderValue(
    isRouteSelected,
    routeMetrics.bestNetGold,
    selectedItemMetrics?.currentListing ?? null
  )
  const headerDelta = isRouteSelected
    ? routeMetrics.delta1h
    : (selectedItemMetrics?.delta1h ?? null)

  const handleSelectRow = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const key = event.currentTarget.dataset.rowKey

      if (!key) {
        return
      }

      setSelectedKey(key)

      if (mobile) {
        setSheetOpen(true)
      }
    },
    [mobile]
  )

  const rows = useMemo<readonly ComparisonRow[]>(() => {
    const itemRows: ComparisonRow[] = spec.market.map((entry) => {
      const metrics = itemMetricsMap.get(entry.marketId)
      const current = metrics?.currentListing ?? null
      const delta24h = metrics?.delta24h ?? null
      const delta7d = metrics?.delta7d ?? null
      const sparkline = metrics?.sparkline ?? []
      const range = metrics?.range ?? null

      return {
        kind: 'item',
        key: entry.marketId,
        entry,
        current,
        delta24h,
        delta7d,
        sparkline,
        range
      }
    })

    return [
      ...itemRows,
      {
        kind: 'route',
        key: ROUTE_SUMMARY_KEY,
        current: routeMetrics.bestNetGold,
        delta24h: routeMetrics.delta24h,
        delta7d: routeMetrics.delta7d,
        sparkline: routeMetrics.sparkline,
        range: routeMetrics.range
      }
    ]
  }, [spec.market, itemMetricsMap, routeMetrics])

  const columns = useMemo(
    () => [
      {
        id: 'item',
        header: <th scope="col">구성품</th>,
        cell: (row: ComparisonRow) => {
          const selected = selectedKey === row.key

          if (row.kind === 'route') {
            return (
              <th scope="row" className="text-left font-semibold">
                <button
                  type="button"
                  className="pkg27-market-row-btn focus-ring-inset"
                  data-row-key={row.key}
                  aria-pressed={selected}
                  onClick={handleSelectRow}
                >
                  <span className="pkg27-item-name">10개 순회수 골드</span>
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
                aria-pressed={selected}
                onClick={handleSelectRow}
              >
                {row.entry.item.iconUrl && (
                  <ItemIcon
                    itemId={null}
                    src={row.entry.item.iconUrl}
                    size="sm"
                    rarity={itemRarityOfGrade(row.entry.item.rarity ?? null)}
                  />
                )}
                <span className="pkg27-item-name">{row.entry.label}</span>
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
              goldText(Math.round(row.current))
            ) : (
              <span className="pkg27-unconfirmed">
                {row.kind === 'route' ? '미확인' : '매물 없음'}
              </span>
            )}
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
    [selectedKey, handleSelectRow]
  )

  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.key,
    columnVisibility: {
      delta7d: !mobile,
      range: !mobile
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
        <ChipGroup
          items={modeItems}
          value={mode}
          aria-label="시세 표시 모드"
          onValueChange={setMode}
        />
      </div>

      {mode === 'manual' ? (
        manualTable
      ) : (
        <>
          {!mobile && (
            <Collapsible.Root
              className="pkg27-market-card"
              open={chartOpen}
              onOpenChange={setChartOpen}
            >
              <Collapsible.Trigger className="pkg27-market-card-trigger focus-ring-inset">
                <div className="pkg27-market-card-title">
                  {selectedItem?.item.iconUrl && (
                    <ItemIcon
                      itemId={null}
                      src={selectedItem.item.iconUrl}
                      size="md"
                      rarity={itemRarityOfGrade(selectedItem.item.rarity ?? null)}
                    />
                  )}
                  <div className="pkg27-market-card-price">
                    <strong className="text-sm font-semibold text-fg">{headerTitle}</strong>
                    <span className="pkg27-market-card-value num">{headerValue}</span>
                    <DeltaText delta={headerDelta} showDiff />
                  </div>
                </div>
                <span className="pkg27-market-toggle-label">
                  {chartOpen ? '차트 접기' : '차트 펼치기'}
                  <MotionChevron variant="tree" />
                </span>
              </Collapsible.Trigger>

              <Collapsible.Panel keepMounted inert={!chartOpen}>
                <div className="pkg27-market-chart-body">
                  <MarketChartBody
                    spec={spec}
                    selectedKey={selectedKey}
                    period={period}
                    onPeriodChange={setPeriod}
                    selectedItem={selectedItem}
                    itemMetrics={selectedItemMetrics}
                    routeMetrics={routeMetrics}
                  />
                </div>
              </Collapsible.Panel>
            </Collapsible.Root>
          )}

          <div className="pkg27-table pkg27-market-table" data-layout="market-comparison">
            <TableScroll>
              <DataTable table={table} wrap aria-labelledby="market" />
            </TableScroll>
          </div>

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
      )}
    </>
  )
}
