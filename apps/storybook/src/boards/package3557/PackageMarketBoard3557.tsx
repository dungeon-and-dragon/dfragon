import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  ChipGroup,
  Collapsible,
  DataTable,
  MotionChevron,
  StatusChip,
  TableScroll,
  TextField,
  TextFieldNumericInput,
  useDataTable
} from '@dfragon/ui'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { LineChart, type LineSeries } from '#shared/ui/chart/LineChart'
import {
  type BoardScenario,
  buildPackageMarketFixture,
  buildTimeAxis,
  compactGoldTick,
  computeChange,
  type MarketItemHistory,
  type MarketRange,
  ROUTE_ROW_ID,
  rangeWindowCount,
  type RouteHistorySeries,
  sliceTail
} from './package3557.fixture'
import './PackageMarketBoard3557.css'

type MarketMode = 'market' | 'manual'

const NARROW_QUERY = '(width < 768px)'

function subscribeNarrow(callback: () => void) {
  const media = window.matchMedia(NARROW_QUERY)
  media.addEventListener('change', callback)

  return () => media.removeEventListener('change', callback)
}

function isNarrow(): boolean {
  return window.matchMedia(NARROW_QUERY).matches
}

const RANGE_ITEMS: readonly { value: MarketRange; label: string }[] = [
  { value: '24h', label: '24시간' },
  { value: '7d', label: '7일' },
  { value: 'all', label: '전체' }
]

const MODE_ITEMS: readonly { value: MarketMode; label: string }[] = [
  { value: 'market', label: '시세 보기' },
  { value: 'manual', label: '판매 희망가' }
]

const WHOLE_GOLD = /^\d+$/

function formatGoldValue(value: number): string {
  return `${goldText(value)} 골드`
}

type DeltaTone = 'up' | 'down' | 'flat'

function directionOf(diff: number): { tone: DeltaTone; arrow: string; sign: string } {
  if (diff > 0) {
    return { tone: 'up', arrow: '▲', sign: '+' }
  }

  if (diff < 0) {
    return { tone: 'down', arrow: '▼', sign: '-' }
  }

  return { tone: 'flat', arrow: '', sign: '' }
}

function strokeForTrend(first: number, last: number): string {
  if (last > first) {
    return 'var(--color-chart-8)'
  }

  if (last < first) {
    return 'var(--color-chart-1)'
  }

  return 'var(--color-chart-base)'
}

function rangeRatioOf(current: number | null, min: number, max: number): number | null {
  if (current === null) {
    return null
  }

  const span = max - min

  if (span === 0) {
    return 0.5
  }

  return Math.min(1, Math.max(0, (current - min) / span))
}

function rowLabelOf(row: TableRow, mobile: boolean): string {
  if (row.kind === 'item') {
    if (mobile) {
      return row.item.shortLabel
    }

    return row.item.label
  }

  if (mobile) {
    return row.shortLabel
  }

  return row.label
}

function formatPriceCell(value: number, mobile: boolean): string {
  if (mobile) {
    return compactGoldTick(value)
  }

  return goldText(value)
}

function DeltaLabel({
  change,
  showAmount = false
}: {
  change: { diff: number; rate: number } | null
  showAmount?: boolean
}) {
  if (change === null) {
    return (
      <span className="pkg3557-delta" data-tone="flat">
        {MISSING_VALUE}
      </span>
    )
  }

  const { tone, arrow, sign } = directionOf(change.diff)
  const absRate = formatNumber(Math.abs(change.rate), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })

  if (showAmount) {
    const absAmount = compactGoldTick(Math.abs(change.diff))

    return (
      <span className="pkg3557-delta" data-tone={tone}>
        {arrow && <span aria-hidden="true">{arrow}</span>}
        <span>
          {absAmount} ({sign}
          {absRate}%)
        </span>
      </span>
    )
  }

  return (
    <span className="pkg3557-delta" data-tone={tone}>
      {arrow && <span aria-hidden="true">{arrow}</span>}
      <span>
        {sign}
        {absRate}%
      </span>
    </span>
  )
}

function Sparkline({ values }: { values: readonly (number | null)[] }) {
  const width = 76
  const height = 22
  const pad = 2
  const defined = values.filter((value): value is number => value !== null)

  if (defined.length < 2) {
    return <span className="text-xs text-fg-subtle">{MISSING_VALUE}</span>
  }

  const min = Math.min(...defined)
  const max = Math.max(...defined)
  const span = max - min || 1
  const first = defined[0]
  const last = defined[defined.length - 1]
  const stroke = strokeForTrend(first, last)

  const segments: string[] = []
  let current: string[] = []

  values.forEach((value, index) => {
    if (value === null) {
      if (current.length > 0) {
        segments.push(`M ${current.join(' L ')}`)
        current = []
      }

      return
    }

    const x = pad + (index / Math.max(1, values.length - 1)) * (width - pad * 2)
    const y = height - pad - ((value - min) / span) * (height - pad * 2)
    current.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
  })

  if (current.length > 0) {
    segments.push(`M ${current.join(' L ')}`)
  }

  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="pkg3557-sparkline"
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

function RangeBar({
  values,
  current
}: {
  values: readonly (number | null)[]
  current: number | null
}) {
  const defined = values.filter((value): value is number => value !== null)

  if (defined.length === 0) {
    return <span className="text-xs text-fg-subtle">{MISSING_VALUE}</span>
  }

  const min = Math.min(...defined)
  const max = Math.max(...defined)
  const ratio = rangeRatioOf(current, min, max)

  return (
    <div className="pkg3557-range-cell">
      <div className="pkg3557-range-track">
        {ratio !== null && (
          <span className="pkg3557-range-marker" style={{ left: `${(ratio * 100).toFixed(1)}%` }} />
        )}
      </div>
      <div className="pkg3557-range-bounds">
        <span>{compactGoldTick(min)}</span>
        <span>{compactGoldTick(max)}</span>
      </div>
    </div>
  )
}

function bestRouteSeriesOf(routes: readonly RouteHistorySeries[]): readonly (number | null)[] {
  const count = routes[0]?.values.length ?? 0

  return Array.from({ length: count }, (_, index) => {
    const candidates = routes
      .map((route) => route.values[index] ?? null)
      .filter((value): value is number => value !== null)

    if (candidates.length === 0) {
      return null
    }

    return Math.max(...candidates)
  })
}

function summaryFactsForItem(
  lowestWindow: readonly (number | null)[],
  soldWindow: readonly (number | null)[]
): readonly { label: string; value: string; tone?: 'up' | 'down' | 'flat' }[] {
  const latestLowest = lowestWindow[lowestWindow.length - 1] ?? null
  const latestSold = soldWindow[soldWindow.length - 1] ?? null
  const definedLowest = lowestWindow.filter((value): value is number => value !== null)

  let vsSold = MISSING_VALUE
  let tone: DeltaTone = 'flat'

  if (latestLowest !== null && latestSold !== null && latestSold !== 0) {
    const diff = latestLowest - latestSold
    const rate = (diff / latestSold) * 100
    const direction = directionOf(diff)
    const arrowPrefix = direction.arrow ? `${direction.arrow} ` : ''
    vsSold = `${arrowPrefix}${compactGoldTick(Math.abs(diff))} (${direction.sign}${formatNumber(
      Math.abs(rate),
      {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      }
    )}%)`
    tone = direction.tone
  }

  const min = definedLowest.length > 0 ? Math.min(...definedLowest) : null
  const max = definedLowest.length > 0 ? Math.max(...definedLowest) : null

  return [
    { label: '최근 거래가 대비', value: vsSold, tone },
    { label: '기간 최저', value: min !== null ? goldText(min) : MISSING_VALUE },
    { label: '기간 최고', value: max !== null ? goldText(max) : MISSING_VALUE }
  ]
}

function summaryFactsForRoutes(
  routes: readonly RouteHistorySeries[],
  windowCount: number
): readonly { label: string; value: string; tone?: 'up' | 'down' | 'flat' }[] {
  const latestRanked = routes
    .map((route) => ({
      label: route.label,
      value: route.values[route.values.length - 1] ?? null
    }))
    .filter((entry): entry is { label: string; value: number } => entry.value !== null)
    .toSorted((a, b) => b.value - a.value)

  const best = latestRanked[0]
  const bestWindow = sliceTail(bestRouteSeriesOf(routes), windowCount).filter(
    (value): value is number => value !== null
  )
  const min = bestWindow.length > 0 ? Math.min(...bestWindow) : null
  const max = bestWindow.length > 0 ? Math.max(...bestWindow) : null

  return [
    { label: '최고 경로', value: best ? best.label : MISSING_VALUE },
    { label: '기간 최저', value: min !== null ? goldText(min) : MISSING_VALUE },
    { label: '기간 최고', value: max !== null ? goldText(max) : MISSING_VALUE }
  ]
}

type TableRow =
  | { kind: 'item'; item: MarketItemHistory }
  | {
      kind: 'routeSummary'
      label: string
      shortLabel: string
      values: readonly (number | null)[]
    }

function RowSelectButton({
  row,
  mobile,
  onSelect
}: {
  row: TableRow
  mobile: boolean
  onSelect: (id: string) => void
}) {
  const rowId = row.kind === 'item' ? row.item.marketId : ROUTE_ROW_ID

  function handleClick() {
    onSelect(rowId)
  }

  return (
    <button type="button" className="pkg3557-row-button focus-ring-inset" onClick={handleClick}>
      {row.kind === 'item' ? (
        row.item.iconUrl && (
          <ItemIcon
            itemId={null}
            src={row.item.iconUrl}
            size="md"
            rarity={itemRarityOfGrade(row.item.rarity)}
          />
        )
      ) : (
        <span className="pkg3557-route-badge" aria-hidden="true">
          10
        </span>
      )}
      <span className="pkg3557-row-name">{rowLabelOf(row, mobile)}</span>
    </button>
  )
}

function ManualPriceField({
  item,
  value,
  onChange
}: {
  item: MarketItemHistory
  value: number | undefined
  onChange: (marketId: string, raw: string, valid: boolean) => void
}) {
  const latest = item.lowest[item.lowest.length - 1] ?? null

  function handleValueChange(raw: string, valid: boolean) {
    onChange(item.marketId, raw, valid)
  }

  return (
    <TextField size="sm">
      <TextFieldNumericInput
        aria-label={`${item.label} 판매 희망가`}
        placeholder={latest !== null ? formatNumber(latest) : undefined}
        value={value ?? ''}
        min={0}
        step={1}
        onValueChange={handleValueChange}
      />
    </TextField>
  )
}

export type PackageMarketBoardProps = Readonly<{
  scenario: BoardScenario
  initialSelectedId?: string
  initialChartOpen?: boolean
  initialSheetOpen?: boolean
  initialRange?: MarketRange
  initialMode?: MarketMode
}>

export function PackageMarketBoard3557({
  scenario,
  initialSelectedId,
  initialChartOpen = true,
  initialSheetOpen = false,
  initialRange = '24h',
  initialMode = 'market'
}: PackageMarketBoardProps) {
  const mobile = useSyncExternalStore(subscribeNarrow, isNarrow)
  const fixture = useMemo(() => buildPackageMarketFixture(scenario), [scenario])

  const [selectedId, setSelectedId] = useState<string>(
    () => initialSelectedId ?? fixture.items[0]?.marketId ?? ROUTE_ROW_ID
  )
  const [chartOpen, setChartOpen] = useState(initialChartOpen)
  const [sheetOpen, setSheetOpen] = useState(initialSheetOpen)
  const [range, setRange] = useState<MarketRange>(initialRange)
  const [mode, setMode] = useState<MarketMode>(fixture.archived ? 'market' : initialMode)
  const [manualPrices, setManualPrices] = useState<ReadonlyMap<string, number>>(() => new Map())

  const windowCount = rangeWindowCount(range, fixture.timestamps.length)
  const windowTimestamps = useMemo(
    () => sliceTail(fixture.timestamps, windowCount),
    [fixture.timestamps, windowCount]
  )
  const { x, timeAxis } = useMemo(
    () => buildTimeAxis(windowTimestamps, range),
    [windowTimestamps, range]
  )

  const bestRouteSeries = useMemo(() => bestRouteSeriesOf(fixture.routes), [fixture.routes])
  const selectedItem = useMemo(
    () => fixture.items.find((item) => item.marketId === selectedId) ?? null,
    [fixture.items, selectedId]
  )
  const isRouteMode = selectedId === ROUTE_ROW_ID || selectedItem === null

  const chartSeries = useMemo<readonly LineSeries[]>(() => {
    if (isRouteMode) {
      return fixture.routes.map((route) => ({
        key: route.key,
        name: route.label,
        color: route.color,
        values: sliceTail(route.values, windowCount)
      }))
    }

    return [
      {
        key: 'lowest',
        name: '최저 등록가',
        color: 'var(--color-chart-1)',
        values: sliceTail(selectedItem.lowest, windowCount)
      },
      {
        key: 'sold',
        name: '최근 거래가',
        color: 'var(--color-chart-base)',
        faded: true,
        values: sliceTail(selectedItem.sold, windowCount)
      }
    ]
  }, [fixture.routes, isRouteMode, selectedItem, windowCount])

  const selectedLatest = isRouteMode
    ? (bestRouteSeries[bestRouteSeries.length - 1] ?? null)
    : (selectedItem.lowest[selectedItem.lowest.length - 1] ?? null)

  const selectedHourChange = isRouteMode
    ? computeChange(bestRouteSeries, 1)
    : computeChange(selectedItem.lowest, 1)

  const summaryFacts = useMemo(() => {
    if (isRouteMode) {
      return summaryFactsForRoutes(fixture.routes, windowCount)
    }

    return summaryFactsForItem(
      sliceTail(selectedItem.lowest, windowCount),
      sliceTail(selectedItem.sold, windowCount)
    )
  }, [fixture.routes, isRouteMode, selectedItem, windowCount])

  const tableRows = useMemo<readonly TableRow[]>(() => {
    const itemRows: TableRow[] = fixture.items.map((item) => ({ kind: 'item', item }))

    if (mode === 'manual') {
      return itemRows
    }

    return [
      ...itemRows,
      {
        kind: 'routeSummary',
        label: '10개 순회수 골드',
        shortLabel: '10개 순회수',
        values: bestRouteSeries
      }
    ]
  }, [bestRouteSeries, fixture.items, mode])

  function handleSelectRow(id: string) {
    setSelectedId(id)

    if (mobile) {
      setSheetOpen(true)
    }
  }

  function handleRangeChange(value: string) {
    setRange(value as MarketRange)
  }

  function handleModeChange(value: string) {
    setMode(value as MarketMode)
  }

  function handleManualPriceChange(marketId: string, raw: string, valid: boolean) {
    if (raw !== '' && (!valid || !WHOLE_GOLD.test(raw))) {
      return
    }

    setManualPrices((prev) => {
      const next = new Map(prev)

      if (raw === '') {
        next.delete(marketId)
      } else {
        next.set(marketId, Number(raw))
      }

      return next
    })
  }

  const columns = useMemo(
    () => [
      {
        id: 'item',
        header: <th scope="col">구성품</th>,
        cell: (row: TableRow) => (
          <th
            scope="row"
            className="text-left font-normal"
            data-summary-row={row.kind === 'routeSummary' ? 'true' : undefined}
          >
            <RowSelectButton row={row} mobile={mobile} onSelect={handleSelectRow} />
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
        cell: (row: TableRow) => {
          const values = row.kind === 'item' ? row.item.lowest : row.values
          const latest = values[values.length - 1] ?? null

          return (
            <td className="table-num font-semibold">
              {latest !== null ? (
                formatPriceCell(latest, mobile)
              ) : (
                <span className="text-xs font-medium text-fg-subtle">매물 없음</span>
              )}
            </td>
          )
        }
      },
      {
        id: 'sold',
        header: (
          <th scope="col" className="table-num">
            최근 거래가
          </th>
        ),
        cell: (row: TableRow) => {
          if (row.kind !== 'item') {
            return <td className="table-num text-fg-subtle">{MISSING_VALUE}</td>
          }

          const latest = row.item.sold[row.item.sold.length - 1] ?? null

          return <td className="table-num">{latest !== null ? goldText(latest) : MISSING_VALUE}</td>
        }
      },
      {
        id: 'change24h',
        header: (
          <th scope="col" className="table-num">
            24시간
          </th>
        ),
        cell: (row: TableRow) => {
          const values = row.kind === 'item' ? row.item.lowest : row.values

          return (
            <td className="table-num">
              <DeltaLabel change={computeChange(values, 24)} />
            </td>
          )
        }
      },
      {
        id: 'change7d',
        header: (
          <th scope="col" className="table-num">
            7일
          </th>
        ),
        cell: (row: TableRow) => {
          const values = row.kind === 'item' ? row.item.lowest : row.values

          return (
            <td className="table-num">
              <DeltaLabel change={computeChange(values, 24 * 7)} />
            </td>
          )
        }
      },
      {
        id: 'sparkline',
        header: <th scope="col">흐름</th>,
        cell: (row: TableRow) => {
          const values = sliceTail(row.kind === 'item' ? row.item.lowest : row.values, windowCount)

          return (
            <td>
              <Sparkline values={values} />
            </td>
          )
        }
      },
      {
        id: 'rangeBar',
        header: <th scope="col">기간 최저 ~ 최고</th>,
        cell: (row: TableRow) => {
          const source = row.kind === 'item' ? row.item.lowest : row.values
          const values = sliceTail(source, windowCount)
          const current = source[source.length - 1] ?? null

          return (
            <td>
              <RangeBar values={values} current={current} />
            </td>
          )
        }
      },
      {
        id: 'manualPrice',
        header: (
          <th scope="col" className="table-num">
            판매 희망가 (골드)
          </th>
        ),
        cell: (row: TableRow) => {
          if (row.kind !== 'item') {
            return <td className="table-num text-fg-subtle">{MISSING_VALUE}</td>
          }

          return (
            <td className="pkg3557-sale-input">
              <ManualPriceField
                item={row.item}
                value={manualPrices.get(row.item.marketId)}
                onChange={handleManualPriceChange}
              />
            </td>
          )
        }
      }
    ],
    [manualPrices, mobile, windowCount]
  )

  const table = useDataTable({
    data: tableRows,
    getRowId: (row) => (row.kind === 'item' ? row.item.marketId : ROUTE_ROW_ID),
    rowSelection: { [selectedId]: true },
    columnVisibility: {
      sold: mode === 'manual',
      change24h: mode === 'market',
      change7d: mode === 'market' && !mobile,
      sparkline: mode === 'market',
      rangeBar: mode === 'market' && !mobile,
      manualPrice: mode === 'manual'
    },
    columns
  })

  const selectedTitle = isRouteMode ? '10개 순회수 골드' : selectedItem.label

  return (
    <div className="pkg3557-shell">
      <article className="blog-article">
        <header className="blog-header">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge blog-badge">블로그</span>
            <StatusChip tone={fixture.statusTone}>{fixture.statusLabel}</StatusChip>
          </div>
          <h1 className="blog-title">{fixture.title}</h1>
          <p>{fixture.lead}</p>
        </header>

        <div className="blog-body">
          <section aria-labelledby="market-history">
            <h2 id="market-history" tabIndex={-1}>
              구성품 시세
            </h2>
            <div className="blog-section-content">
              {!mobile && (
                <Collapsible.Root
                  className="pkg3557-chart-card"
                  open={chartOpen}
                  onOpenChange={setChartOpen}
                >
                  <Collapsible.Trigger className="pkg3557-chart-trigger focus-ring-inset">
                    <div className="pkg3557-chart-head-main">
                      {!isRouteMode && selectedItem.iconUrl ? (
                        <ItemIcon
                          itemId={null}
                          src={selectedItem.iconUrl}
                          size="md"
                          rarity={itemRarityOfGrade(selectedItem.rarity)}
                        />
                      ) : (
                        <span className="pkg3557-route-badge" aria-hidden="true">
                          10
                        </span>
                      )}
                      <span className="pkg3557-chart-item-name">{selectedTitle}</span>
                      <span className="pkg3557-chart-price">
                        {selectedLatest !== null ? formatGoldValue(selectedLatest) : '매물 없음'}
                      </span>
                      <DeltaLabel change={selectedHourChange} showAmount />
                    </div>
                    <span className="pkg3557-chart-toggle-label">
                      <span>{chartOpen ? '차트 접기' : '차트 펼치기'}</span>
                      <MotionChevron variant="tree" />
                    </span>
                  </Collapsible.Trigger>

                  <Collapsible.Panel keepMounted inert={!chartOpen}>
                    <div className="pkg3557-chart-panel">
                      <div className="pkg3557-chart-toolbar">
                        <ChipGroup
                          aria-label="시세 기간"
                          items={RANGE_ITEMS}
                          value={range}
                          onValueChange={handleRangeChange}
                        />
                        <span className="pkg3557-table-meta">{fixture.referenceTime}</span>
                      </div>
                      <div className="pkg3557-chart-canvas">
                        <LineChart
                          label={`${selectedTitle} 시세 추이`}
                          x={x}
                          timeAxis={timeAxis}
                          series={chartSeries}
                          formatTick={compactGoldTick}
                          formatValue={formatGoldValue}
                          height={240}
                          fitValues
                        />
                      </div>
                      <dl className="pkg3557-summary-grid">
                        {summaryFacts.map((fact) => (
                          <div key={fact.label} className="pkg3557-summary-cell">
                            <dt className="pkg3557-summary-label">{fact.label}</dt>
                            <dd className="pkg3557-summary-value" data-tone={fact.tone}>
                              {fact.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </Collapsible.Panel>
                </Collapsible.Root>
              )}

              <div className="pkg3557-table-toolbar">
                {!fixture.archived ? (
                  <ChipGroup
                    aria-label="시세 표 보기 모드"
                    items={MODE_ITEMS}
                    value={mode}
                    onValueChange={handleModeChange}
                  />
                ) : (
                  <StatusChip tone="neutral">보관 시세</StatusChip>
                )}
                <div className="pkg3557-table-meta">
                  <span>{fixture.referenceTime}</span>
                  <span>단위 골드</span>
                </div>
              </div>

              <div className="pkg3557-table">
                <TableScroll>
                  <DataTable table={table} wrap aria-labelledby="market-history" />
                </TableScroll>
              </div>
            </div>
          </section>
        </div>
      </article>

      {mobile && (
        <BottomSheet open={sheetOpen} title={selectedTitle} onOpenChange={setSheetOpen}>
          <div className="pkg3557-sheet-content">
            <div className="pkg3557-sheet-price-row">
              <span className="pkg3557-sheet-price">
                {selectedLatest !== null ? formatGoldValue(selectedLatest) : '매물 없음'}
              </span>
              <DeltaLabel change={selectedHourChange} showAmount />
            </div>

            <ChipGroup
              aria-label="모바일 시세 기간"
              items={RANGE_ITEMS}
              value={range}
              onValueChange={handleRangeChange}
            />

            <div className="pkg3557-chart-canvas">
              <LineChart
                label={`${selectedTitle} 시세 추이`}
                x={x}
                timeAxis={timeAxis}
                series={chartSeries}
                formatTick={compactGoldTick}
                formatValue={formatGoldValue}
                height={200}
                fitValues
              />
            </div>

            <dl className="pkg3557-sheet-summary">
              {summaryFacts.map((fact) => (
                <div key={fact.label} className="pkg3557-summary-cell">
                  <dt className="pkg3557-summary-label">{fact.label}</dt>
                  <dd className="pkg3557-summary-value" data-tone={fact.tone}>
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </BottomSheet>
      )}
    </div>
  )
}
