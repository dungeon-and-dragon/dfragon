import { AWAKENING, PACKAGE_INTERVAL_MS, type PackageQuote } from '@dfragon/lib/package-analysis'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, useMemo } from 'react'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { fetchPackageSnapshot } from '#pages/blog/api/package-prices'
import { AWAKENING_2027_PACKAGE, FOREST_BAND_PACKAGE } from './packages-data'
import type { PackageBlogSpec } from './package-types'

const end = Date.parse(AWAKENING.saleEndsAt)
const COLLECTION_DELAY_MS = 30_000
const MAX_TIMEOUT_MS = 2_147_483_647
const MINUTE_MS = 60_000

export function applyPackageQuotes(
  quotes: readonly PackageQuote[],
  ended: boolean
): PackageBlogSpec {
  const spec = AWAKENING_2027_PACKAGE
  const listings = new Map<string, number | null>()
  const sales = new Map<string, number | null>()
  const times: number[] = []

  for (const { kind, marketId, gold, checkedAt } of quotes) {
    if (!Object.hasOwn(AWAKENING.items, marketId) || Date.parse(checkedAt) >= end) {
      continue
    }

    const target = kind === 'listing' ? listings : sales
    target.set(marketId, gold)
    times.push(Date.parse(checkedAt))
  }

  const first = Math.min(...times)
  const last = Math.max(...times)
  const fetchedAt = times.length ? new Date(first).toISOString() : undefined
  const range =
    fetchedAt && first !== last && Math.floor(first / MINUTE_MS) !== Math.floor(last / MINUTE_MS)
      ? ' ~ ' + formatSeoulFullDateTime(new Date(last).toISOString())
      : ''
  const reference = fetchedAt ? formatSeoulFullDateTime(fetchedAt) + range : '미확인'
  const rewards = spec.rewards.map((reward) => {
    const gold = sales.get(reward.id) ?? null

    return { ...reward, gold }
  })

  const statusLabel = ended ? '판매 종료' : spec.statusLabel
  const statusTone = ended ? 'neutral' : spec.statusTone

  const marketReference = '시세 기준 ' + reference
  const market = spec.market.map((item) => {
    const lowest = listings.get(item.marketId) ?? null
    const sold = sales.get(item.marketId) ?? null

    return { ...item, lowest, sold }
  })

  const milestones = spec.milestones.map((item) => {
    const reward = rewards.find((row) => row.label === item.rewardName)

    if (!reward) {
      return item
    }

    const replacementPending = reward.gold === null

    return { ...item, replacementGold: reward.gold, replacementPending }
  })

  const basis = spec.basis.map((item) => {
    if (item.label !== '시세 기준') {
      return item
    }

    const value = reference + (ended ? ' 판매 종료 시세 보관' : ' 매시 00분부터 10분 간격으로 갱신')

    return { label: item.label, value }
  })

  return {
    ...spec,
    fetchedAt,
    statusLabel,
    statusTone,
    marketReference,
    market,
    rewards,
    milestones,
    basis
  }
}

export function usePackageMarket(analysisKey: string, initiallyEnded: boolean) {
  const scheduled = analysisKey === AWAKENING.slug
  const [ended, setEnded] = useState(initiallyEnded)
  const { data, refetch } = useQuery({
    queryKey: ['blog', 'package-snapshot', analysisKey, AWAKENING.revision],
    queryFn: fetchPackageSnapshot,
    enabled: scheduled,
    retry: false,
    refetchInterval: ended
      ? false
      : () => PACKAGE_INTERVAL_MS - ((Date.now() - COLLECTION_DELAY_MS) % PACKAGE_INTERVAL_MS),
    staleTime: 0,
    refetchOnWindowFocus: !ended,
    refetchOnReconnect: !ended
  })

  useEffect(() => {
    if (!scheduled || ended) {
      return
    }

    let timer: number

    function check() {
      const remaining = end - Date.now()

      if (remaining <= 0) {
        setEnded(true)
        refetch()

        return
      }

      timer = window.setTimeout(check, Math.min(remaining, MAX_TIMEOUT_MS))
    }

    check()

    return () => window.clearTimeout(timer)
  }, [scheduled, ended, refetch])

  return useMemo(
    () => (scheduled ? applyPackageQuotes(data ?? [], ended) : FOREST_BAND_PACKAGE),
    [scheduled, data, ended]
  )
}
