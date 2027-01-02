import { AWAKENING, PACKAGE_INTERVAL_MS, type PackageQuote } from '@dfragon/lib/package-analysis'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import {
  type PackageMarketHistory,
  packageHistoryQuery,
  packageSnapshotQuery
} from '#pages/blog/api/package-prices'
import { resolveCurrentObservation } from './market-history'
import { AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from './packages-data'
import type { PackageBlogSpec } from './package-types'

const end = Date.parse(AWAKENING.saleEndsAt)
const COLLECTION_DELAY_MS = 30_000
const SHORT_RETRY_MS = 15_000
const SHORT_RETRY_WINDOW_MS = 5 * 60_000
const MAX_TIMEOUT_MS = 2_147_483_647
const MINUTE_MS = 60_000

export function nextPackageMarketRefetchMs(
  now: number,
  latestSlotMs: number | null,
  ended: boolean
): number | false {
  if (ended || now >= end) {
    return false
  }

  const currentSlot = now - (now % PACKAGE_INTERVAL_MS)
  const elapsedInSlot = now - currentSlot

  if (
    elapsedInSlot >= COLLECTION_DELAY_MS &&
    elapsedInSlot < SHORT_RETRY_WINDOW_MS &&
    (latestSlotMs === null || latestSlotMs < currentSlot)
  ) {
    return SHORT_RETRY_MS
  }

  const target =
    elapsedInSlot < COLLECTION_DELAY_MS
      ? currentSlot + COLLECTION_DELAY_MS
      : currentSlot + PACKAGE_INTERVAL_MS + COLLECTION_DELAY_MS

  return Math.max(1_000, Math.min(target, end) - now)
}

export function applyPackageQuotes(
  quotes: readonly PackageQuote[],
  ended: boolean,
  rate = AWAKENING_2027_PACKAGE.rate,
  history?: PackageMarketHistory
): PackageBlogSpec {
  const spec = AWAKENING_2027_PACKAGE
  const listings = new Map<string, { gold: number | null; checkedAt: string }>()
  const sales = new Map<string, { gold: number | null; checkedAt: string }>()
  const times: number[] = []

  for (const { kind, marketId, gold, checkedAt } of quotes) {
    if (!Object.hasOwn(AWAKENING.items, marketId) || Date.parse(checkedAt) >= end) {
      continue
    }

    const target = kind === 'listing' ? listings : sales
    target.set(marketId, { gold, checkedAt })
    times.push(Date.parse(checkedAt))
  }

  const market = spec.market.map((item) => {
    const listingEntry = listings.get(item.marketId)
    const salesEntry = sales.get(item.marketId)
    const historyItem = history?.items[item.marketId]
    const resolvedListing = resolveCurrentObservation(historyItem?.listing, history?.scheduledAt, {
      value: listingEntry?.gold ?? null,
      observed: listingEntry !== undefined,
      checkedAt: listingEntry?.checkedAt
    })
    const resolvedSales = resolveCurrentObservation(historyItem?.sales, history?.scheduledAt, {
      value: salesEntry?.gold ?? null,
      observed: salesEntry !== undefined,
      checkedAt: salesEntry?.checkedAt
    })

    if (resolvedListing.checkedAtMs !== null) {
      times.push(resolvedListing.checkedAtMs)
    }

    if (resolvedSales.checkedAtMs !== null) {
      times.push(resolvedSales.checkedAtMs)
    }

    const lowestCheckedAt =
      resolvedListing.checkedAtMs !== null
        ? new Date(resolvedListing.checkedAtMs).toISOString()
        : undefined
    const soldCheckedAt =
      resolvedSales.checkedAtMs !== null
        ? new Date(resolvedSales.checkedAtMs).toISOString()
        : undefined

    return {
      ...item,
      lowest: resolvedListing.value,
      lowestObserved: resolvedListing.observed,
      lowestCheckedAt,
      sold: resolvedSales.value,
      soldObserved: resolvedSales.observed,
      soldCheckedAt
    }
  })

  const first = Math.min(...times)
  const last = Math.max(...times)
  const fetchedAt = times.length ? new Date(first).toISOString() : undefined
  const range =
    fetchedAt && first !== last && Math.floor(first / MINUTE_MS) !== Math.floor(last / MINUTE_MS)
      ? ' ~ ' + formatSeoulFullDateTime(new Date(last).toISOString())
      : ''
  const reference = fetchedAt ? formatSeoulFullDateTime(fetchedAt) + range : '미확인'
  const statusLabel = ended ? '판매 종료' : spec.statusLabel
  const statusTone = ended ? 'neutral' : spec.statusTone

  const marketReference = '시세 기준 ' + reference

  const basis = spec.basis.map((item) => {
    if (item.label !== '시세 기준') {
      return item
    }

    const value = reference + (ended ? ' 판매 종료 시세 보관' : ' 매시 정각마다 갱신')

    return { label: item.label, value }
  })

  return {
    ...spec,
    rate,
    fetchedAt,
    history,
    statusLabel,
    statusTone,
    marketReference,
    market,
    basis
  }
}

export function usePackageMarket(analysisKey: string, initiallyEnded: boolean) {
  const scheduled = analysisKey === AWAKENING.slug
  const [ended, setEnded] = useState(initiallyEnded)

  const snapshotQuery = useQuery({
    ...packageSnapshotQuery,
    enabled: scheduled,
    refetchInterval: (query) => {
      const latestQuoteMs = query.state.data?.quotes.reduce<number | null>((max, item) => {
        const at = Date.parse(item.checkedAt)

        if (max === null || at > max) {
          return at
        }

        return max
      }, null)

      return nextPackageMarketRefetchMs(Date.now(), latestQuoteMs ?? null, ended)
    },
    refetchOnWindowFocus: !ended,
    refetchOnReconnect: !ended
  })

  const historyQuery = useQuery({
    ...packageHistoryQuery,
    enabled: scheduled,
    refetchInterval: (query) => {
      const lastSlot = query.state.data?.scheduledAt.at(-1)
      const latestSlotMs = lastSlot ? Date.parse(lastSlot) : null

      return nextPackageMarketRefetchMs(Date.now(), latestSlotMs, ended)
    },
    refetchOnWindowFocus: !ended,
    refetchOnReconnect: !ended
  })

  const refetchSnapshot = snapshotQuery.refetch
  const refetchHistory = historyQuery.refetch

  useEffect(() => {
    if (!scheduled || ended) {
      return
    }

    let timer: number

    function check() {
      const remaining = end - Date.now()

      if (remaining <= 0) {
        setEnded(true)
        refetchSnapshot()
        refetchHistory()

        return
      }

      timer = window.setTimeout(check, Math.min(remaining, MAX_TIMEOUT_MS))
    }

    check()

    return () => window.clearTimeout(timer)
  }, [scheduled, ended, refetchSnapshot, refetchHistory])

  return useMemo(
    () =>
      scheduled
        ? applyPackageQuotes(
            snapshotQuery.data?.quotes ?? [],
            ended,
            snapshotQuery.data?.goldRate?.wonPerMillionGold,
            historyQuery.data
          )
        : FOREST_BAND_PACKAGE,
    [scheduled, snapshotQuery.data, historyQuery.data, ended]
  )
}
