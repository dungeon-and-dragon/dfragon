import { createContext, type ReactNode, useContext } from 'react'
import { useProfessionCatalog, useProfessionPrices } from '#entities/profession/@x/blog'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { type Budget, guides } from './leveling-builds'

const marketItems = new Map<string, string>()
for (const { plans } of guides) {
  for (const { master } of plans) {
    for (const item of master.purchases.keys()) {
      if (item.npcGold === undefined) {
        marketItems.set(item.itemKey, item.name)
      }
    }
  }
}

function useLevelingPrices() {
  const { data, isError } = useProfessionCatalog()
  const catalog = data?.catalog
  const cubeKey = catalog?.constants.colorlessCubeItemKey
  const items = new Map(marketItems)

  if (cubeKey !== undefined) {
    items.set(cubeKey, '무색 큐브 조각')
  }

  const keys = [...items.keys()].filter((key) => {
    const item = catalog?.items[key]

    return item?.tradeable === true && item.neopleItemId !== null
  })
  const { prices, loading, failed } = useProfessionPrices(keys)
  const units = new Map<string, number>()
  const missing: string[] = []
  const times: string[] = []

  for (const [key, name] of items) {
    const price = prices[key]

    if (!keys.includes(key)) {
      missing.push(name + ' (시세 미확인)')
    } else if (price?.status === 'ok' && price.unitPrice !== null) {
      units.set(key, price.unitPrice)
      times.push(price.checkedAt)
    } else if (price?.status === 'no_listing') {
      missing.push(name + ' (매물 없음)')
    } else if (price || failed.includes(key)) {
      missing.push(name + ' (조회 실패)')
    }
  }

  const checkedAt = times.sort((a, b) => Date.parse(a) - Date.parse(b))[0]

  const pending = !isError && (!catalog || loading)

  return { units, cubeKey, checkedAt, missing, loading: pending, isError }
}

const PriceContext = createContext<ReturnType<typeof useLevelingPrices> | null>(null)

export function LevelingPrices({ children }: { children: ReactNode }) {
  const prices = useLevelingPrices()

  return <PriceContext value={prices}>{children}</PriceContext>
}

export function PriceStatus() {
  const market = useContext(PriceContext)

  if (!market || market.loading) {
    return <p role="status">시세 조회 중입니다. 2026-12-25 기준 참고 금액을 표시합니다.</p>
  }

  if (market.isError) {
    return <p role="status">시세를 불러오지 못해 2026-12-25 기준 참고 금액을 표시합니다.</p>
  }

  const { checkedAt, missing } = market

  return (
    <p role="status">
      {checkedAt && (
        <>
          시세 확인 <time dateTime={checkedAt}>{formatSeoulFullDateTime(checkedAt)}</time> (가장
          이른 시각)
        </>
      )}
      {missing.length > 0 && (
        <>
          {' '}
          {missing.join(', ')}. 해당 재료가 필요한 경로는 2026-12-25 기준 참고 금액을 표시합니다.
        </>
      )}
    </p>
  )
}

function liveCost(budget: Budget, market: ReturnType<typeof useLevelingPrices>) {
  let total = budget.fee

  if (budget.cubes > 0) {
    const unitPrice = market.cubeKey !== undefined ? market.units.get(market.cubeKey) : undefined

    if (unitPrice === undefined) {
      return null
    }

    total += unitPrice * budget.cubes
  }

  for (const [item, quantity] of budget.purchases) {
    const unitPrice = item.npcGold ?? market.units.get(item.itemKey)

    if (unitPrice === undefined) {
      return null
    }

    total += quantity * unitPrice
  }

  return Math.round(total)
}

export function EstimatedGold({ budget }: { budget: Budget }) {
  const market = useContext(PriceContext)
  const total = market && !market.isError && !market.loading ? liveCost(budget, market) : null

  return (
    <>
      {(total ?? budget.reference).toLocaleString('ko-KR')}
      {total === null && <span className="blog-reference">참고가</span>}
    </>
  )
}
