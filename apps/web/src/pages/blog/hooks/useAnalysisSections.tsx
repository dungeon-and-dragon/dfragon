import { useRef, useState } from 'react'
import type { PackageArticle } from '#entities/blog'
import { calculate, defaultInputs, type Calculator, type Prices } from '#pages/blog/calculator'
import {
  PurchaseSummary,
  Market,
  Routes,
  Rounds,
  Rewards,
  LatestPrices
} from '#pages/blog/components/PackageAnalysis'
import { usePackagePrices } from './usePackagePrices'

function useCalculator(article: PackageArticle, latest: ReturnType<typeof usePackagePrices>) {
  const [input, setInput] = useState(() => defaultInputs(article))
  const { active, routes, charge } = calculate(article, input, latest.snapshot)
  const beforeEdit = useRef(input)

  function start() {
    beforeEdit.current = input
  }

  function cancel() {
    setInput(beforeEdit.current)
  }

  function update(patch: Partial<Calculator>) {
    setInput((previous) => ({ ...previous, ...patch }))
  }

  function reset() {
    setInput(defaultInputs(article))
  }

  function applyPrices(prices: Prices) {
    update({ prices })
  }

  function changeRoute(route: string) {
    update({ route })
  }

  function editPrice(id: string, amount: number) {
    const prices = { ...input.prices, [id]: amount }
    const route = active.marketIds.includes(id)
      ? input.route
      : (routes.find((entry) => entry.marketIds.includes(id))?.value ?? input.route)

    update({ prices, route })
  }

  function editBenefits(edits: Record<number, number>) {
    const benefits = { ...input.benefits, [input.route]: edits }
    update({ benefits })
  }

  return {
    article,
    input,
    active,
    routes,
    charge,
    update,
    reset,
    applyPrices,
    changeRoute,
    editPrice,
    editBenefits,
    editing: { start, cancel }
  }
}

export type Controls = ReturnType<typeof useCalculator>

export function useAnalysisSections(slug: string, article: PackageArticle, ended: boolean) {
  const latest = usePackagePrices(slug, article, ended)
  const controls = useCalculator(article, latest)

  return [
    { id: 'summary', title: '10개 구매 요약', body: <PurchaseSummary {...controls} /> },
    { id: 'market', title: '구성품 경매장 시세', body: <Market {...controls} /> },
    { id: 'routes', title: '판매 경로 비교', body: <Routes {...controls} /> },
    { id: 'rounds', title: '회차별 부담액', body: <Rounds {...controls} /> },
    { id: 'rewards', title: '종결 보상 실사용 비교', body: <Rewards {...controls} /> },
    {
      id: 'latest',
      title: '지금 시세로 다시 계산하면',
      body: <LatestPrices latest={latest} {...controls} />
    }
  ]
}
